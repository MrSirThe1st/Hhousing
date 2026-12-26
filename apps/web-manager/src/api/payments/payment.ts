import type {
  ApiResult,
  AuthSession,
  CreatePaymentOutput,
  MarkPaymentPaidOutput,
  ListPaymentsOutput
} from "@hhousing/api-contracts";
import {
  Permission,
  parseCreatePaymentInput,
  parseMarkPaymentPaidInput
} from "@hhousing/api-contracts";
import type {
  AllocatePaymentToInvoiceOutput,
  FinanceLedgerRepository,
  InvoiceRepository,
  OrganizationPropertyUnitRepository,
  PaymentRepository,
  TenantLeaseRepository
} from "@hhousing/data-access";
import { allocatePaymentToInvoiceOnClient } from "@hhousing/data-access";
import type { Payment } from "@hhousing/domain";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../shared";
import type { TeamPermissionRepository } from "../organizations/permissions";
import { requirePermission } from "../organizations/permissions";
import { logOperatorAuditEvent } from "../audit-log";
import { tryNotifyPaidInvoice } from "../../lib/notifications/paid-invoice-notification";
import type { notifyPaidInvoice } from "../../lib/notifications/paid-invoice-notification";
import { tryNotifyPaymentReceipt } from "../../lib/notifications/payment-receipt-notification";
import {
  postLedgerAfterPaymentCreated,
  postLedgerAfterPaymentMarkedPaid
} from "../finance/post-payment-ledger";
import {
  cancelPaymentWithLedger,
  createPaymentWithLedger,
  markPaymentPaidWithLedger,
  paymentChargePeriod
} from "../finance/finance-write-transaction";

export interface CreatePaymentRequest {
  body: unknown;
  session: AuthSession | null;
}

export interface CreatePaymentResponse {
  status: number;
  body: ApiResult<CreatePaymentOutput>;
}

export interface CreatePaymentDeps {
  repository: PaymentRepository;
  createId: () => string;
  teamFunctionsRepository: TeamPermissionRepository;
  /** Ledger dual-write / cutover. Optional for tests. */
  ledger?: FinanceLedgerRepository;
  createLedgerPublicId?: () => string;
  /** When true (production routes), ops+ledger share one DB transaction. */
  transactional?: boolean;
}

export async function createPayment(
  request: CreatePaymentRequest,
  deps: CreatePaymentDeps
): Promise<CreatePaymentResponse> {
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

  const parsed = parseCreatePaymentInput(request.body);
  if (!parsed.success) {
    return { status: mapErrorCodeToHttpStatus(parsed.code), body: parsed };
  }

  if (parsed.data.organizationId !== sessionResult.data.organizationId) {
    return {
      status: 403,
      body: { success: false, code: "FORBIDDEN", error: "Organization mismatch" }
    };
  }

  const paymentInput = {
    id: deps.createId(),
    organizationId: parsed.data.organizationId,
    leaseId: parsed.data.leaseId,
    tenantId: parsed.data.tenantId,
    amount: parsed.data.amount,
    currencyCode: parsed.data.currencyCode,
    dueDate: parsed.data.dueDate,
    note: parsed.data.note,
    paymentKind: parsed.data.paymentKind ?? "other" as const,
    billingFrequency: parsed.data.billingFrequency ?? "one_time" as const,
    sourceLeaseChargeTemplateId: parsed.data.sourceLeaseChargeTemplateId ?? null,
    isInitialCharge: parsed.data.isInitialCharge ?? false,
    paymentMethod: parsed.data.paymentMethod ?? null
  };

  let payment;
  try {
    if (deps.ledger && deps.transactional) {
      payment = await createPaymentWithLedger({
        paymentInput,
        createLedgerPublicId: deps.createLedgerPublicId ?? deps.createId,
        createdByUserId: sessionResult.data.userId
      });
    } else {
      payment = await deps.repository.createPayment(paymentInput);
      if (deps.ledger) {
        try {
          await postLedgerAfterPaymentCreated({
            payment,
            ledger: deps.ledger,
            createPublicId: deps.createLedgerPublicId ?? deps.createId,
            createdByUserId: sessionResult.data.userId
          });
        } catch {
          return {
            status: 500,
            body: {
              success: false,
              code: "INTERNAL_ERROR",
              error: "Ledger posting failed after payment create"
            }
          };
        }
      }
    }
  } catch (error) {
    if (error instanceof Error && error.message === "LEASE_NOT_FOUND") {
      return {
        status: 404,
        body: { success: false, code: "NOT_FOUND", error: "Lease not found" }
      };
    }
    if (error instanceof Error && error.message === "PAYMENT_METHOD_SCHEMA_NOT_READY") {
      return {
        status: 503,
        body: {
          success: false,
          code: "INTERNAL_ERROR",
          error:
            "paymentMethod requires migration 0078 (apply before deploy). Contact platform ops."
        }
      };
    }
    if (deps.ledger && deps.transactional) {
      return {
        status: 500,
        body: {
          success: false,
          code: "INTERNAL_ERROR",
          error: "Ledger posting failed after payment create"
        }
      };
    }
    throw error;
  }

  await logOperatorAuditEvent({
    session: sessionResult.data,
    actionKey: "finance.payment.created",
    entityType: "payment",
    entityId: payment.id,
    metadata: {
      leaseId: payment.leaseId,
      tenantId: payment.tenantId,
      amount: payment.amount,
      currencyCode: payment.currencyCode,
      paymentKind: payment.paymentKind,
      paymentMethod: payment.paymentMethod
    }
  });

  return { status: 201, body: { success: true, data: payment } };
}

export interface MarkPaymentPaidRequest {
  paymentId: string;
  body: unknown;
  session: AuthSession | null;
}

export interface MarkPaymentPaidResponse {
  status: number;
  body: ApiResult<MarkPaymentPaidOutput>;
}

export interface MarkPaymentPaidDeps {
  repository: PaymentRepository;
  teamFunctionsRepository: TeamPermissionRepository;
  invoiceRepository?: InvoiceRepository;
  tenantRepository?: TenantLeaseRepository;
  organizationRepository?: OrganizationPropertyUnitRepository;
  notifyPaidInvoice?: typeof notifyPaidInvoice;
  /** Ledger dual-write / cutover. Optional for tests. */
  ledger?: FinanceLedgerRepository;
  createLedgerPublicId?: () => string;
  /** When true (production routes), ops+ledger share one DB transaction. */
  transactional?: boolean;
}

export async function markPaymentPaid(
  request: MarkPaymentPaidRequest,
  deps: MarkPaymentPaidDeps
): Promise<MarkPaymentPaidResponse> {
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

  const parsed = parseMarkPaymentPaidInput(
    request.paymentId,
    request.body,
    sessionResult.data.organizationId ?? ""
  );
  if (!parsed.success) {
    return { status: mapErrorCodeToHttpStatus(parsed.code), body: parsed };
  }

  let payment: Awaited<ReturnType<PaymentRepository["markPaymentPaid"]>>;
  let syncResult: AllocatePaymentToInvoiceOutput | null = null;
  const exchangeRateId = parsed.data.exchangeRateId ?? null;

  try {
    if (deps.ledger && deps.transactional) {
      payment = await markPaymentPaidWithLedger({
        markPaidInput: parsed.data,
        createLedgerPublicId:
          deps.createLedgerPublicId ?? (() => `fle_${parsed.data.paymentId}_paid`),
        createdByUserId: sessionResult.data.userId,
        afterPaidBeforeLedger: async (client, paidPayment) => {
          // Deposits are liabilities. They must not settle a rent invoice.
          if (paidPayment.paymentKind === "deposit") {
            return { settlementOverride: null };
          }
          // NHO-31/33: allocate inside same TX; FX settlement overrides tenant_payment currency.
          const allocated = await allocatePaymentToInvoiceOnClient(client, {
            organizationId: paidPayment.organizationId,
            paymentId: paidPayment.id,
            leaseId: paidPayment.leaseId,
            tenantId: paidPayment.tenantId,
            amount: paidPayment.amount,
            currencyCode: paidPayment.currencyCode,
            dueDate: paidPayment.dueDate,
            paidDate: paidPayment.paidDate ?? parsed.data.paidDate,
            period: paymentChargePeriod(paidPayment),
            exchangeRateId,
            rateSelectedByUserId: exchangeRateId
              ? sessionResult.data.userId
              : null
          });
          syncResult = allocated;
          if (!allocated.unmatched && allocated.fx) {
            return {
              settlementOverride: {
                amount: allocated.fx.convertedAmount,
                currencyCode: allocated.fx.settlementCurrencyCode
              }
            };
          }
          return { settlementOverride: null };
        }
      });
    } else {
      payment = await deps.repository.markPaymentPaid(parsed.data);
      if (payment && payment.status === "paid" && payment.paymentKind !== "deposit" && deps.invoiceRepository) {
        syncResult = await deps.invoiceRepository.allocatePaymentToInvoice({
          organizationId: payment.organizationId,
          paymentId: payment.id,
          leaseId: payment.leaseId,
          tenantId: payment.tenantId,
          amount: payment.amount,
          currencyCode: payment.currencyCode,
          dueDate: payment.dueDate,
          paidDate: payment.paidDate ?? parsed.data.paidDate,
          period: paymentChargePeriod(payment),
          exchangeRateId,
          rateSelectedByUserId: exchangeRateId
            ? sessionResult.data.userId
            : null
        });
      }
      if (deps.ledger && payment && payment.status === "paid") {
        const paidPayment = payment;
        const settlementOverride =
          syncResult && !syncResult.unmatched && syncResult.fx
            ? {
                amount: syncResult.fx.convertedAmount,
                currencyCode: syncResult.fx.settlementCurrencyCode
              }
            : null;
        try {
          await postLedgerAfterPaymentMarkedPaid({
            payment: paidPayment,
            ledger: deps.ledger,
            createPublicId:
              deps.createLedgerPublicId ?? (() => `fle_${paidPayment.id}_paid`),
            createdByUserId: sessionResult.data.userId,
            settlementOverride
          });
        } catch {
          return {
            status: 500,
            body: {
              success: false,
              code: "INTERNAL_ERROR",
              error: "Ledger posting failed after payment mark paid"
            }
          };
        }
      }
    }
  } catch (error) {
    if (error instanceof Error && error.message === "PAYMENT_METHOD_SCHEMA_NOT_READY") {
      return {
        status: 503,
        body: {
          success: false,
          code: "INTERNAL_ERROR",
          error:
            "paymentMethod requires migration 0078 (apply before deploy). Contact platform ops."
        }
      };
    }
    if (deps.ledger && deps.transactional) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("MARK_PAYMENT_PAID_TRANSACTION_FAILED", {
        paymentId: request.paymentId,
        organizationId: sessionResult.data.organizationId,
        error: message
      });
      const readOnly = message.includes("read-only transaction");
      return {
        status: 500,
        body: {
          success: false,
          code: "INTERNAL_ERROR",
          error: readOnly
            ? "Payment could not be updated"
            : "Ledger posting failed after payment mark paid"
        }
      };
    }
    throw error;
  }

  if (payment === null) {
    return {
      status: 404,
      body: { success: false, code: "NOT_FOUND", error: "Payment not found or already cancelled" }
    };
  }

  if (payment.status === "paid" && deps.tenantRepository && deps.invoiceRepository) {
    const organization = deps.organizationRepository
      ? await deps.organizationRepository.getOrganizationById(payment.organizationId)
      : null;
    await tryNotifyPaymentReceipt({
      payment,
      invoice: syncResult?.invoice ?? null,
      organizationId: payment.organizationId,
      tenantId: payment.tenantId,
      invoiceRepository: deps.invoiceRepository,
      tenantRepository: deps.tenantRepository,
      organizationRepository: deps.organizationRepository,
      organization
    });
  }

  if (
    syncResult &&
    !syncResult.unmatched &&
    syncResult.invoice &&
    deps.notifyPaidInvoice &&
    deps.tenantRepository &&
    deps.invoiceRepository
  ) {
    await tryNotifyPaidInvoice({
      invoice: syncResult.invoice,
      paymentId: payment.id,
      paymentAmount: syncResult.fx?.convertedAmount ?? payment.amount,
      organizationId: payment.organizationId,
      tenantId: payment.tenantId,
      invoiceRepository: deps.invoiceRepository,
      tenantRepository: deps.tenantRepository,
      organizationRepository: deps.organizationRepository,
      notifyPaidInvoice: deps.notifyPaidInvoice
    });
  }

  await logOperatorAuditEvent({
    session: sessionResult.data,
    actionKey: "finance.payment.mark_paid",
    entityType: "payment",
    entityId: payment.id,
    metadata: {
      leaseId: payment.leaseId,
      tenantId: payment.tenantId,
      amount: payment.amount,
      currencyCode: payment.currencyCode,
      paidDate: payment.paidDate
    }
  });

  return { status: 200, body: { success: true, data: payment } };
}

export interface ListPaymentsRequest {
  organizationId: string | null;
  leaseId: string | null;
  status: string | null;
  session: AuthSession | null;
}

export interface ListPaymentsResponse {
  status: number;
  body: ApiResult<ListPaymentsOutput>;
}

export interface ListPaymentsDeps {
  repository: PaymentRepository;
  teamFunctionsRepository: TeamPermissionRepository;
}

export async function listPayments(
  request: ListPaymentsRequest,
  deps: ListPaymentsDeps
): Promise<ListPaymentsResponse> {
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

  const organizationId = request.organizationId ?? sessionResult.data.organizationId ?? "";

  if (organizationId !== sessionResult.data.organizationId) {
    return {
      status: 403,
      body: { success: false, code: "FORBIDDEN", error: "Organization mismatch" }
    };
  }

  const payments = await deps.repository.listPayments({
    organizationId,
    leaseId: request.leaseId ?? undefined,
    status: request.status ?? undefined
  });

  return { status: 200, body: { success: true, data: { payments } } };
}

export interface CancelPaymentServiceInput {
  paymentId: string;
  organizationId: string;
}

/**
 * Internal helper: cancel payment + void related ledger posts in one TX.
 * No product cancel UI yet — exported for tests and future route wiring.
 */
export async function cancelPaymentAndVoidLedger(
  input: CancelPaymentServiceInput
): Promise<Payment | null> {
  return cancelPaymentWithLedger({
    paymentId: input.paymentId,
    organizationId: input.organizationId
  });
}
