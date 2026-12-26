import type {
  ApiResult,
  AuthSession,
  GetInvoiceDetailOutput,
  IssueInvoiceOutput,
  ListInvoicesOutput,
  VoidInvoiceOutput
} from "@hhousing/api-contracts";
import {
  Permission,
  parseIssueInvoiceInput,
  parseListInvoicesFilter,
  parseVoidInvoiceInput
} from "@hhousing/api-contracts";
import { buildPeriodInvoiceDraft, resolveMonthlyRentForPeriod, type Lease, type PeriodInvoiceDraft } from "@hhousing/domain";
import type { InvoiceRepository, TenantLeaseRepository } from "@hhousing/data-access";
import { logOperatorAuditEvent } from "../audit-log";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../shared";
import type { TeamPermissionRepository } from "../organizations/permissions";
import { requirePermission } from "../organizations/permissions";

export interface ListInvoicesRequest {
  organizationId: string | null;
  leaseId: string | null;
  status: string | null;
  emailStatus: string | null;
  year: string | null;
  session: AuthSession | null;
}

export interface ListInvoicesResponse {
  status: number;
  body: ApiResult<ListInvoicesOutput>;
}

export interface ListInvoicesDeps {
  repository: InvoiceRepository;
  teamFunctionsRepository: TeamPermissionRepository;
}

export async function listInvoices(
  request: ListInvoicesRequest,
  deps: ListInvoicesDeps
): Promise<ListInvoicesResponse> {
  const sessionResult = requireOperatorSession(request.session);
  if (!sessionResult.success) {
    return { status: mapErrorCodeToHttpStatus(sessionResult.code), body: sessionResult };
  }

  const permissionResult = await requirePermission(
    sessionResult.data,
    Permission.VIEW_PAYMENTS,
    deps.teamFunctionsRepository
  );
  if (!permissionResult.success) {
    return { status: 403, body: permissionResult };
  }

  const parsed = parseListInvoicesFilter({
    organizationId: request.organizationId,
    leaseId: request.leaseId,
    status: request.status,
    emailStatus: request.emailStatus,
    year: request.year,
    sessionOrganizationId: sessionResult.data.organizationId
  });
  if (!parsed.success) {
    return { status: mapErrorCodeToHttpStatus(parsed.code), body: parsed };
  }

  const invoices = await deps.repository.listInvoices(parsed.data);
  return { status: 200, body: { success: true, data: { invoices } } };
}

export interface GetInvoiceDetailRequest {
  invoiceId: string;
  session: AuthSession | null;
}

export interface GetInvoiceDetailResponse {
  status: number;
  body: ApiResult<GetInvoiceDetailOutput>;
}

export interface GetInvoiceDetailDeps {
  repository: InvoiceRepository;
  teamFunctionsRepository: TeamPermissionRepository;
}

export async function getInvoiceDetail(
  request: GetInvoiceDetailRequest,
  deps: GetInvoiceDetailDeps
): Promise<GetInvoiceDetailResponse> {
  const sessionResult = requireOperatorSession(request.session);
  if (!sessionResult.success) {
    return { status: mapErrorCodeToHttpStatus(sessionResult.code), body: sessionResult };
  }

  const permissionResult = await requirePermission(
    sessionResult.data,
    Permission.VIEW_PAYMENTS,
    deps.teamFunctionsRepository
  );
  if (!permissionResult.success) {
    return { status: 403, body: permissionResult };
  }

  const detail = await deps.repository.getInvoiceDetail(request.invoiceId, sessionResult.data.organizationId);
  if (!detail) {
    return {
      status: 404,
      body: { success: false, code: "NOT_FOUND", error: "Invoice not found" }
    };
  }

  return {
    status: 200,
    body: {
      success: true,
      data: {
        invoice: detail.invoice,
        applications: detail.applications,
        creditBalance: detail.creditBalance
      }
    }
  };
}

export interface VoidInvoiceRequest {
  invoiceId: string;
  body: unknown;
  session: AuthSession | null;
}

export interface VoidInvoiceResponse {
  status: number;
  body: ApiResult<VoidInvoiceOutput>;
}

export interface VoidInvoiceDeps {
  repository: InvoiceRepository;
  teamFunctionsRepository: TeamPermissionRepository;
}

export async function voidInvoice(
  request: VoidInvoiceRequest,
  deps: VoidInvoiceDeps
): Promise<VoidInvoiceResponse> {
  const sessionResult = requireOperatorSession(request.session);
  if (!sessionResult.success) {
    return { status: mapErrorCodeToHttpStatus(sessionResult.code), body: sessionResult };
  }

  const permissionResult = await requirePermission(
    sessionResult.data,
    Permission.RECORD_PAYMENT,
    deps.teamFunctionsRepository,
    true
  );
  if (!permissionResult.success) {
    return { status: 403, body: permissionResult };
  }

  const parsed = parseVoidInvoiceInput(
    request.invoiceId,
    request.body,
    sessionResult.data.organizationId
  );
  if (!parsed.success) {
    return { status: mapErrorCodeToHttpStatus(parsed.code), body: parsed };
  }

  const result = await deps.repository.voidInvoice(
    request.invoiceId,
    sessionResult.data.organizationId,
    parsed.data.reason
  );
  if (!result) {
    return {
      status: 404,
      body: { success: false, code: "NOT_FOUND", error: "Invoice not found" }
    };
  }

  await logOperatorAuditEvent({
    organizationId: sessionResult.data.organizationId,
    actorMemberId: sessionResult.data.memberships.find((membership) => membership.organizationId === sessionResult.data.organizationId)?.id ?? null,
    actionKey: "operations.invoice.voided",
    entityType: "invoice",
    entityId: result.invoice.id,
    metadata: {
      creditAdjustedAmount: result.creditAdjustedAmount,
      status: result.invoice.status
    }
  });

  return {
    status: 200,
    body: {
      success: true,
      data: {
        invoice: result.invoice,
        creditAdjustedAmount: result.creditAdjustedAmount
      }
    }
  };
}

export interface IssueInvoiceRequest {
  body: unknown;
  session: AuthSession | null;
}

export interface IssueInvoiceResponse {
  status: number;
  body: ApiResult<IssueInvoiceOutput>;
}

export interface IssueInvoiceDeps {
  repository: InvoiceRepository;
  leaseRepository: TenantLeaseRepository;
  teamFunctionsRepository: TeamPermissionRepository;
  createLedgerPublicId: () => string;
  /** Override for tests; defaults to UTC today. */
  todayIsoDate?: () => string;
}

/** Reads the same lease terms and charge templates for preview and issuance. */
export async function loadPeriodInvoiceDraft(
  lease: Pick<Lease, "id" | "organizationId" | "monthlyRentAmount" | "currencyCode" | "dueDayOfMonth">,
  period: string,
  leaseRepository: Pick<TenantLeaseRepository, "listLeaseChargeTemplates" | "listLeaseEconomicTerms">
): Promise<ApiResult<PeriodInvoiceDraft>> {
  const chargeTemplates = await leaseRepository.listLeaseChargeTemplates(
    lease.id,
    lease.organizationId
  );

  // NHO-34: resolve rent from effective-dated terms for the period (history preserved).
  let monthlyRent = lease.monthlyRentAmount;
  try {
    const terms = await leaseRepository.listLeaseEconomicTerms(
      lease.id,
      lease.organizationId
    );
    monthlyRent = resolveMonthlyRentForPeriod({
      period,
      fallbackMonthlyRent: lease.monthlyRentAmount,
      terms
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === "LEASE_ECONOMIC_TERMS_SCHEMA_NOT_READY") {
      // 0077 not applied — fall back to leases.monthly_rent_amount for draft build.
      // Amend API itself returns 503; issuance remains usable with current lease rent.
      monthlyRent = lease.monthlyRentAmount;
    } else {
      throw error;
    }
  }

  try {
    return {
      success: true,
      data: buildPeriodInvoiceDraft({
        monthlyRent,
        currencyCode: lease.currencyCode,
        dueDay: lease.dueDayOfMonth,
        period,
        chargeTemplates
      })
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "INVALID_DRAFT";
    return { success: false, code: "VALIDATION_ERROR", error: message };
  }
}

/**
 * NHO-30 issue-before-collect. Persists invoice + lines and posts (or links)
 * the ledger charge. Requires migration 0073 applied in the target DB.
 */
export async function issueInvoice(
  request: IssueInvoiceRequest,
  deps: IssueInvoiceDeps
): Promise<IssueInvoiceResponse> {
  const sessionResult = requireOperatorSession(request.session);
  if (!sessionResult.success) {
    return { status: mapErrorCodeToHttpStatus(sessionResult.code), body: sessionResult };
  }

  const permissionResult = await requirePermission(
    sessionResult.data,
    Permission.RECORD_PAYMENT,
    deps.teamFunctionsRepository,
    true
  );
  if (!permissionResult.success) {
    return { status: 403, body: permissionResult };
  }

  const parsed = parseIssueInvoiceInput(
    request.body,
    sessionResult.data.organizationId
  );
  if (!parsed.success) {
    return { status: mapErrorCodeToHttpStatus(parsed.code), body: parsed };
  }

  const lease = await deps.leaseRepository.getLeaseById(
    parsed.data.leaseId,
    sessionResult.data.organizationId
  );
  if (!lease) {
    return {
      status: 404,
      body: { success: false, code: "NOT_FOUND", error: "Lease not found" }
    };
  }

  const draftResult = await loadPeriodInvoiceDraft(lease, parsed.data.period, deps.leaseRepository);
  if (!draftResult.success) {
    return { status: 400, body: draftResult };
  }
  const draft = draftResult.data;

  const issueDate =
    parsed.data.issueDate ??
    (deps.todayIsoDate ? deps.todayIsoDate() : new Date().toISOString().slice(0, 10));

  try {
    const result = await deps.repository.issueInvoice({
      organizationId: sessionResult.data.organizationId,
      leaseId: lease.id,
      period: parsed.data.period,
      issueDate,
      dueDate: draft.dueDate,
      currencyCode: draft.currencyCode,
      totalAmount: draft.totalAmount,
      lines: draft.lines,
      createLedgerPublicId: deps.createLedgerPublicId,
      createdByUserId: sessionResult.data.userId
    });

    await logOperatorAuditEvent({
      organizationId: sessionResult.data.organizationId,
      actorMemberId:
        sessionResult.data.memberships.find(
          (membership) => membership.organizationId === sessionResult.data.organizationId
        )?.id ?? null,
      actionKey: "operations.invoice.issued",
      entityType: "invoice",
      entityId: result.invoice.id,
      metadata: {
        period: parsed.data.period,
        totalAmount: result.invoice.totalAmount,
        legacyChargeLinked: result.legacyChargeLinked,
        ledgerChargeEventId: result.ledgerChargeEventId
      }
    });

    return {
      status: 201,
      body: {
        success: true,
        data: {
          invoice: result.invoice,
          legacyChargeLinked: result.legacyChargeLinked,
          ledgerChargeEventId: result.ledgerChargeEventId
        }
      }
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === "INVOICE_ALREADY_ISSUED_FOR_PERIOD") {
      return {
        status: 409,
        body: {
          success: false,
          code: "CONFLICT",
          error: "Invoice already issued for this lease period"
        }
      };
    }
    if (message === "LEASE_NOT_FOUND") {
      return {
        status: 404,
        body: { success: false, code: "NOT_FOUND", error: "Lease not found" }
      };
    }
    // Migration 0073 not applied yet — surface a clear operator-facing error.
    if (
      /ledger_charge_event_id|legacy_charge_linked|invoice_line_items/i.test(message) ||
      /column .* does not exist/i.test(message) ||
      /relation .* does not exist/i.test(message)
    ) {
      return {
        status: 503,
        body: {
          success: false,
          code: "INTERNAL_ERROR",
          error:
            "Invoice issue requires migration 0073 (apply before deploy). Contact platform ops."
        }
      };
    }
    throw error;
  }
}
