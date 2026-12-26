import type { ApiResult, AuthSession } from "@hhousing/api-contracts";
import { Permission } from "@hhousing/api-contracts";
import type {
  InvoiceRepository,
  OrganizationPropertyUnitRepository,
  PaymentRepository,
  TenantLeaseRepository
} from "@hhousing/data-access";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../shared";
import type { TeamPermissionRepository } from "../organizations/permissions";
import { requirePermission } from "../organizations/permissions";
import { getScopedPortfolioData } from "../../lib/operator-scope-portfolio";
import { loadReceiptById, loadReceiptCatalog, type ReceiptCatalog } from "../../lib/receipts/load-receipts";
import type { ReceiptRecord } from "../../lib/receipts/receipt-model";
import { paymentReceiptId, quittanceId } from "../../lib/receipts/receipt-model";
import { tryNotifyPaymentReceipt } from "../../lib/notifications/payment-receipt-notification";
import { tryNotifyPaidInvoice } from "../../lib/notifications/paid-invoice-notification";
import type { notifyPaidInvoice } from "../../lib/notifications/paid-invoice-notification";
import type { MembershipAuthSession } from "@hhousing/api-contracts";

export interface ListReceiptsResponse {
  status: number;
  body: ApiResult<ReceiptCatalog>;
}

export async function listReceipts(
  session: AuthSession | null,
  deps: {
    paymentRepository: PaymentRepository;
    invoiceRepository: InvoiceRepository;
    leaseRepository: TenantLeaseRepository;
    teamFunctionsRepository: TeamPermissionRepository;
  }
): Promise<ListReceiptsResponse> {
  const sessionResult = requireOperatorSession(session);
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

  const scoped = await getScopedPortfolioData(sessionResult.data as MembershipAuthSession);
  const catalog = await loadReceiptCatalog({
    organizationId: sessionResult.data.organizationId,
    scoped,
    paymentRepository: deps.paymentRepository,
    invoiceRepository: deps.invoiceRepository,
    leaseRepository: deps.leaseRepository
  });

  return { status: 200, body: { success: true, data: catalog } };
}

export async function getReceipt(
  session: AuthSession | null,
  kind: string,
  sourceId: string,
  deps: {
    paymentRepository: PaymentRepository;
    invoiceRepository: InvoiceRepository;
    leaseRepository: TenantLeaseRepository;
    teamFunctionsRepository: TeamPermissionRepository;
  }
): Promise<{ status: number; body: ApiResult<ReceiptRecord> }> {
  const sessionResult = requireOperatorSession(session);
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

  const receiptId =
    kind === "payment" ? paymentReceiptId(sourceId) : kind === "quittance" ? quittanceId(sourceId) : null;
  if (!receiptId) {
    return {
      status: 400,
      body: { success: false, code: "VALIDATION_ERROR", error: "Type de reçu invalide" }
    };
  }

  const scoped = await getScopedPortfolioData(sessionResult.data as MembershipAuthSession);
  const receipt = await loadReceiptById({
    receiptId,
    organizationId: sessionResult.data.organizationId,
    scoped,
    paymentRepository: deps.paymentRepository,
    invoiceRepository: deps.invoiceRepository,
    leaseRepository: deps.leaseRepository
  });

  if (!receipt) {
    return {
      status: 404,
      body: { success: false, code: "NOT_FOUND", error: "Reçu introuvable" }
    };
  }

  return { status: 200, body: { success: true, data: receipt } };
}

export async function resendReceipt(
  session: AuthSession | null,
  kind: string,
  sourceId: string,
  deps: {
    paymentRepository: PaymentRepository;
    invoiceRepository: InvoiceRepository;
    leaseRepository: TenantLeaseRepository;
    organizationRepository?: OrganizationPropertyUnitRepository;
    teamFunctionsRepository: TeamPermissionRepository;
    notifyPaidInvoice?: typeof notifyPaidInvoice;
  }
): Promise<{ status: number; body: ApiResult<{ receipt: ReceiptRecord }> }> {
  const sessionResult = requireOperatorSession(session);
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

  const loaded = await getReceipt(session, kind, sourceId, deps);
  if (!loaded.body.success) {
    return { status: loaded.status, body: loaded.body };
  }

  const receipt = loaded.body.data;
  if (receipt.validity !== "valid") {
    return {
      status: 409,
      body: { success: false, code: "CONFLICT", error: "Ce document n'est plus valable et ne peut pas être renvoyé." }
    };
  }

  const organization = deps.organizationRepository
    ? await deps.organizationRepository.getOrganizationById(sessionResult.data.organizationId)
    : null;

  if (receipt.kind === "payment") {
    const payment = await deps.paymentRepository.getPaymentById(
      receipt.paymentId,
      sessionResult.data.organizationId
    );
    if (!payment) {
      return { status: 404, body: { success: false, code: "NOT_FOUND", error: "Paiement introuvable" } };
    }
    await tryNotifyPaymentReceipt({
      payment,
      organizationId: payment.organizationId,
      tenantId: payment.tenantId,
      invoiceRepository: deps.invoiceRepository,
      tenantRepository: deps.leaseRepository,
      organizationRepository: deps.organizationRepository,
      organization,
      retryFailed: true
    });
  } else {
    const invoice = await deps.invoiceRepository.getInvoiceById(
      receipt.invoiceId,
      sessionResult.data.organizationId
    );
    if (!invoice) {
      return { status: 404, body: { success: false, code: "NOT_FOUND", error: "Facture introuvable" } };
    }
    await tryNotifyPaidInvoice({
      invoice,
      paymentId: invoice.sourcePaymentId ?? invoice.id,
      paymentAmount: invoice.totalAmount,
      organizationId: invoice.organizationId,
      tenantId: invoice.tenantId,
      invoiceRepository: deps.invoiceRepository,
      tenantRepository: deps.leaseRepository,
      organizationRepository: deps.organizationRepository,
      notifyPaidInvoice: deps.notifyPaidInvoice,
      retryFailed: true
    });
  }

  return { status: 200, body: { success: true, data: { receipt } } };
}
