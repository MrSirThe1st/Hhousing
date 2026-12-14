import type {
  ApiResult,
  AuthSession,
  CreateLeaseOutput,
  CreateLeaseChargeInput,
  ListLeasesOutput
} from "@hhousing/api-contracts";
import { Permission, parseCreateLeaseInput, validateTenantPhoneForLease } from "@hhousing/api-contracts";
import { calculateMonthlyProration, type SkippableInitialChargeType } from "@hhousing/domain";
import type {
  FinanceLedgerRepository,
  PaymentRepository,
  TenantLeaseRepository
} from "@hhousing/data-access";
import { requirePermission, type TeamPermissionRepository } from "../organizations/permissions";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../shared";
import { logOperatorAuditEvent } from "../audit-log";
import { createTenantInvitation, type CreateTenantInvitationDeps } from "../tenants/tenant-invitations";
import { postLedgerAfterPaymentCreated } from "../finance/post-payment-ledger";

export interface CreateLeaseRequest {
  body: unknown;
  session: AuthSession | null;
}

export interface CreateLeaseResponse {
  status: number;
  body: ApiResult<CreateLeaseOutput>;
}

export interface CreateLeaseDeps {
  repository: TenantLeaseRepository;
  paymentRepository: PaymentRepository;
  teamFunctionsRepository: TeamPermissionRepository;
  createId: () => string;
  createPaymentId: () => string;
  ledger?: FinanceLedgerRepository;
  createLedgerPublicId?: () => string;
  invitationDeps?: Pick<
    CreateTenantInvitationDeps,
    "organizationRepository" | "sendInvitationEmail" | "sendInvitationWhatsApp" | "notificationChannels" | "inviteLinkBaseUrl"
  > & {
    createInvitationId: () => string;
  };
}

function buildInitialCharges(
  chargeRecords: Array<CreateLeaseChargeInput & { id: string }>,
  startDate: string,
  monthlyRentAmount: number,
  skipInitialChargeTypes: SkippableInitialChargeType[] = []
): Array<{
  label: string;
  amount: number;
  dueDate: string;
  paymentKind: "rent" | "deposit" | "prorated_rent" | "fee" | "other";
  billingFrequency: "one_time" | "monthly" | "quarterly" | "annually";
  sourceLeaseChargeTemplateId: string | null;
}> {
  const skip = new Set(skipInitialChargeTypes);
  const initialCharges: Array<{
    label: string;
    amount: number;
    dueDate: string;
    paymentKind: "rent" | "deposit" | "prorated_rent" | "fee" | "other";
    billingFrequency: "one_time" | "monthly" | "quarterly" | "annually";
    sourceLeaseChargeTemplateId: string | null;
  }> = chargeRecords.flatMap((charge) => {
    if (charge.frequency !== "one_time") {
      return [];
    }

    const paymentKind: "rent" | "deposit" | "prorated_rent" | "fee" | "other" = charge.chargeType === "deposit"
      ? "deposit"
      : charge.chargeType === "prorated_rent"
        ? "prorated_rent"
        : charge.chargeType === "fee"
          ? "fee"
          : charge.chargeType === "rent"
            ? "rent"
            : "other";

    if (
      (paymentKind === "deposit" && skip.has("deposit"))
      || (paymentKind === "prorated_rent" && skip.has("prorated_rent"))
      || (paymentKind === "fee" && skip.has("fee"))
      || (paymentKind === "other" && skip.has("other"))
    ) {
      return [];
    }

    return [{
      label: charge.label,
      amount: charge.amount,
      dueDate: charge.startDate,
      paymentKind,
      billingFrequency: "one_time",
      sourceLeaseChargeTemplateId: charge.id
    }];
  });

  const hasProratedRent = initialCharges.some((charge) => charge.paymentKind === "prorated_rent");
  if (!hasProratedRent && !skip.has("first_rent")) {
    initialCharges.push({
      label: "Premier mois de loyer",
      amount: monthlyRentAmount,
      dueDate: startDate,
      paymentKind: "rent",
      billingFrequency: "monthly",
      sourceLeaseChargeTemplateId: null
    });
  }

  return initialCharges;
}

export async function createLease(
  request: CreateLeaseRequest,
  deps: CreateLeaseDeps
): Promise<CreateLeaseResponse> {
  const sessionResult = requireOperatorSession(request.session);
  if (!sessionResult.success) {
    return { status: mapErrorCodeToHttpStatus(sessionResult.code), body: sessionResult };
  }

  const permissionResult = await requirePermission(
    sessionResult.data,
    Permission.CREATE_LEASE,
    deps.teamFunctionsRepository,
    true
  );
  if (!permissionResult.success) {
    return {
      status: mapErrorCodeToHttpStatus(permissionResult.code),
      body: permissionResult
    };
  }

  const parsed = parseCreateLeaseInput(request.body);
  if (!parsed.success) {
    return { status: mapErrorCodeToHttpStatus(parsed.code), body: parsed };
  }

  if (parsed.data.organizationId !== sessionResult.data.organizationId) {
    return {
      status: 403,
      body: { success: false, code: "FORBIDDEN", error: "Organization mismatch" }
    };
  }

  try {
    const tenant = await deps.repository.getTenantById(parsed.data.tenantId, parsed.data.organizationId);
    if (!tenant) {
      return {
        status: 404,
        body: { success: false, code: "NOT_FOUND", error: "Tenant not found" }
      };
    }

    const phoneValidation = validateTenantPhoneForLease(tenant.phone);
    if (!phoneValidation.success) {
      return { status: mapErrorCodeToHttpStatus(phoneValidation.code), body: phoneValidation };
    }

    const isExistingTenant = parsed.data.moveInMode === "existing_tenant";
    const proration = !isExistingTenant && parsed.data.paymentFrequency === "monthly"
      ? calculateMonthlyProration({
        startDate: parsed.data.startDate,
        monthlyRentAmount: parsed.data.monthlyRentAmount
      })
      : null;

    const chargeRecords = (parsed.data.charges ?? []).map((charge) => ({
      id: deps.createId(),
      organizationId: parsed.data.organizationId,
      label: charge.label,
      chargeType: charge.chargeType,
      amount: charge.amount,
      currencyCode: charge.currencyCode,
      frequency: charge.frequency,
      startDate: charge.startDate,
      endDate: charge.endDate ?? null
    }));

    if (proration?.isProrated && !chargeRecords.some((charge) => charge.chargeType === "prorated_rent")) {
      chargeRecords.push({
        id: deps.createId(),
        organizationId: parsed.data.organizationId,
        label: proration.label,
        chargeType: "prorated_rent",
        amount: proration.proratedAmount,
        currencyCode: parsed.data.currencyCode,
        frequency: "one_time",
        startDate: parsed.data.startDate,
        endDate: null
      });
    }

    const effectivePaymentStartDate = proration?.isProrated
      ? proration.regularBillingStartDate
      : parsed.data.paymentStartDate ?? parsed.data.startDate;
    const effectiveDueDayOfMonth = proration?.isProrated
      ? Number(proration.regularBillingStartDate.substring(8, 10))
      : parsed.data.dueDayOfMonth ?? Number(effectivePaymentStartDate.substring(8, 10));

    const depositFromCharges = parsed.data.charges?.filter((charge) => charge.chargeType === "deposit").reduce((sum, charge) => sum + charge.amount, 0) ?? 0;
    const externalDepositAmount = parsed.data.externalDepositAmount;
    const depositAmount = externalDepositAmount ?? depositFromCharges;
    const leaseStatus = parsed.data.activateImmediately ? "active" : "pending";

    const lease = await deps.repository.createLease({
      id: deps.createId(),
      organizationId: parsed.data.organizationId,
      unitId: parsed.data.unitId,
      tenantId: parsed.data.tenantId,
      startDate: parsed.data.startDate,
      endDate: parsed.data.endDate,
      monthlyRentAmount: parsed.data.monthlyRentAmount,
      currencyCode: parsed.data.currencyCode,
      termType: parsed.data.termType ?? (parsed.data.endDate === null ? "month_to_month" : "fixed"),
      fixedTermMonths: parsed.data.fixedTermMonths ?? null,
      autoRenewToMonthly: parsed.data.autoRenewToMonthly ?? false,
      paymentFrequency: parsed.data.paymentFrequency ?? "monthly",
      paymentStartDate: effectivePaymentStartDate,
      dueDayOfMonth: effectiveDueDayOfMonth,
      depositAmount,
      moveInMode: parsed.data.moveInMode ?? "standard",
      depositSettledExternally: externalDepositAmount !== null && externalDepositAmount !== undefined,
      depositSettledNote: parsed.data.externalDepositNote ?? null,
      status: leaseStatus,
      signedAt: leaseStatus === "active" ? parsed.data.startDate : null,
      signingMethod: leaseStatus === "active" ? "physical" : null,
      charges: chargeRecords
    });

    const initialCharges = buildInitialCharges(
      chargeRecords,
      parsed.data.startDate,
      parsed.data.monthlyRentAmount,
      parsed.data.skipInitialChargeTypes ?? []
    );

    const createdPayments = await Promise.all(initialCharges.map((charge) => deps.paymentRepository.createPayment({
      id: deps.createPaymentId(),
      organizationId: parsed.data.organizationId,
      leaseId: lease.id,
      tenantId: parsed.data.tenantId,
      amount: charge.amount,
      currencyCode: parsed.data.currencyCode,
      dueDate: charge.dueDate,
      note: charge.label,
      paymentKind: charge.paymentKind,
      billingFrequency: charge.billingFrequency,
      sourceLeaseChargeTemplateId: charge.sourceLeaseChargeTemplateId,
      isInitialCharge: true
    })));

    if (externalDepositAmount !== null && externalDepositAmount !== undefined) {
      const externalDepositPayment = await deps.paymentRepository.createPayment({
        id: deps.createPaymentId(),
        organizationId: parsed.data.organizationId,
        leaseId: lease.id,
        tenantId: parsed.data.tenantId,
        amount: externalDepositAmount,
        currencyCode: parsed.data.currencyCode,
        dueDate: parsed.data.externalDepositPaidDate ?? parsed.data.startDate,
        note: parsed.data.externalDepositNote ?? "Payé avant l'enregistrement",
        paymentKind: "deposit",
        billingFrequency: "one_time",
        sourceLeaseChargeTemplateId: null,
        isInitialCharge: false,
        status: "paid",
        paidDate: parsed.data.externalDepositPaidDate ?? parsed.data.startDate
      });
      createdPayments.push(externalDepositPayment);
    }

    if (deps.ledger) {
      try {
        for (const payment of createdPayments) {
          await postLedgerAfterPaymentCreated({
            payment,
            ledger: deps.ledger,
            createPublicId: deps.createLedgerPublicId ?? deps.createPaymentId,
            createdByUserId: sessionResult.data.userId
          });
        }
      } catch {
        return {
          status: 500,
          body: {
            success: false,
            code: "INTERNAL_ERROR",
            error: "Ledger posting failed after lease payment create"
          }
        };
      }
    }

    let invitationSent = false;
    let invitationWarning: string | null = null;
    const shouldInvite = parsed.data.sendMobileInvite && lease.status === "active" && Boolean(deps.invitationDeps);
    if (shouldInvite && deps.invitationDeps) {
      const invitationResult = await createTenantInvitation(
        {
          tenantId: parsed.data.tenantId,
          session: sessionResult.data
        },
        {
          repository: deps.repository,
          teamFunctionsRepository: deps.teamFunctionsRepository,
          createId: deps.invitationDeps.createInvitationId,
          inviteLinkBaseUrl: deps.invitationDeps.inviteLinkBaseUrl,
          organizationRepository: deps.invitationDeps.organizationRepository,
          sendInvitationEmail: deps.invitationDeps.sendInvitationEmail,
          sendInvitationWhatsApp: deps.invitationDeps.sendInvitationWhatsApp,
          notificationChannels: deps.invitationDeps.notificationChannels
        }
      );

      if (invitationResult.body.success) {
        invitationSent = true;
      } else {
        invitationWarning = invitationResult.body.error;
        console.warn("Lease created but tenant invitation failed", {
          leaseId: lease.id,
          tenantId: parsed.data.tenantId,
          code: invitationResult.body.code,
          error: invitationResult.body.error
        });
      }
    }

    await logOperatorAuditEvent({
      session: sessionResult.data,
      actionKey: "operations.lease.created",
      entityType: "lease",
      entityId: lease.id,
      metadata: {
        unitId: lease.unitId,
        tenantId: lease.tenantId,
        startDate: lease.startDate,
        endDate: lease.endDate,
        monthlyRentAmount: lease.monthlyRentAmount,
        currencyCode: lease.currencyCode,
        moveInMode: lease.moveInMode,
        status: lease.status,
        invitationSent,
        invitationWarning
      }
    });

    return { status: 201, body: { success: true, data: lease } };
  } catch (error) {
    if (error instanceof Error && error.message === "UNIT_NOT_AVAILABLE") {
      const isExistingTenant = typeof request.body === "object"
        && request.body !== null
        && (request.body as Record<string, unknown>).moveInMode === "existing_tenant";

      return {
        status: 400,
        body: {
          success: false,
          code: "VALIDATION_ERROR",
          error: isExistingTenant
            ? "Cette unité a déjà un bail actif, ou elle n'est pas disponible. Terminez l'ancien bail avant d'en créer un nouveau."
            : "Le logement doit exister et être libre pour créer un bail"
        }
      };
    }

    const pgCode = typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code ?? "")
      : "";
    if (pgCode === "23505") {
      return {
        status: 400,
        body: {
          success: false,
          code: "VALIDATION_ERROR",
          error: "Cette unité a déjà un bail actif. Terminez l'ancien bail avant d'en créer un nouveau."
        }
      };
    }

    console.error("Failed to create lease", error);
    const message = error instanceof Error ? error.message : "Failed to create lease";
    return {
      status: 500,
      body: {
        success: false,
        code: "INTERNAL_ERROR",
        error: message.startsWith("Failed to create lease") ? message : `Failed to create lease: ${message}`
      }
    };
  }
}

export interface ListLeasesRequest {
  organizationId: string | null;
  session: AuthSession | null;
}

export interface ListLeasesResponse {
  status: number;
  body: ApiResult<ListLeasesOutput>;
}

export interface ListLeasesDeps {
  repository: TenantLeaseRepository;
  teamFunctionsRepository: TeamPermissionRepository;
}

export async function listLeases(
  request: ListLeasesRequest,
  deps: ListLeasesDeps
): Promise<ListLeasesResponse> {
  const sessionResult = requireOperatorSession(request.session);
  if (!sessionResult.success) {
    return { status: mapErrorCodeToHttpStatus(sessionResult.code), body: sessionResult };
  }

  const permissionResult = await requirePermission(
    sessionResult.data,
    Permission.VIEW_LEASE,
    deps.teamFunctionsRepository
  );
  if (!permissionResult.success) {
    return {
      status: mapErrorCodeToHttpStatus(permissionResult.code),
      body: permissionResult
    };
  }

  const organizationId = request.organizationId ?? sessionResult.data.organizationId ?? "";

  if (organizationId !== sessionResult.data.organizationId) {
    return {
      status: 403,
      body: { success: false, code: "FORBIDDEN", error: "Organization mismatch" }
    };
  }

  const leases = await deps.repository.listLeasesByOrganization(organizationId);
  return { status: 200, body: { success: true, data: { leases } } };
}
