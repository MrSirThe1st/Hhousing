import type { Invoice, InvoicePaymentApplication, Payment } from "@hhousing/domain";
import { paymentKindLabel, paymentMethodLabel } from "./receipt-labels";

export type ReceiptKind = "payment" | "quittance";
export type ReceiptValidity = "valid" | "cancelled";

export interface ReceiptFxSnapshot {
  originalAmount: number;
  originalCurrencyCode: string;
  appliedRate: number;
  convertedAmount: number;
  settlementCurrencyCode: string;
}

export interface PaymentReceiptRecord {
  id: string;
  kind: "payment";
  reference: string;
  validity: ReceiptValidity;
  paymentId: string;
  leaseId: string;
  tenantId: string;
  tenantName: string;
  propertyName: string;
  unitLabel: string;
  paidDate: string;
  amount: number;
  currencyCode: string;
  paymentKind: Payment["paymentKind"];
  paymentKindLabel: string;
  paymentMethodLabel: string;
  allocationLabel: string;
  invoiceNumber: string | null;
  invoicePeriod: string | null;
  appliedAmount: number | null;
  fx: ReceiptFxSnapshot | null;
}

export interface QuittanceRecord {
  id: string;
  kind: "quittance";
  reference: string;
  validity: ReceiptValidity;
  invoiceId: string;
  invoiceNumber: string;
  leaseId: string;
  tenantId: string;
  tenantName: string;
  propertyName: string;
  unitLabel: string;
  period: string | null;
  paidAt: string | null;
  amount: number;
  currencyCode: string;
  fxLines: ReceiptFxSnapshot[];
}

export type ReceiptRecord = PaymentReceiptRecord | QuittanceRecord;

export function paymentReceiptId(paymentId: string): string {
  return `payment:${paymentId}`;
}

export function quittanceId(invoiceId: string): string {
  return `quittance:${invoiceId}`;
}

export function parseReceiptId(receiptId: string): { kind: ReceiptKind; sourceId: string } | null {
  if (receiptId.startsWith("payment:") && receiptId.length > "payment:".length) {
    return { kind: "payment", sourceId: receiptId.slice("payment:".length) };
  }
  if (receiptId.startsWith("quittance:") && receiptId.length > "quittance:".length) {
    return { kind: "quittance", sourceId: receiptId.slice("quittance:".length) };
  }
  return null;
}

export function paymentReceiptReference(payment: Payment): string {
  const year = (payment.paidDate ?? payment.dueDate).slice(0, 4);
  return `REC-${year}-${payment.id}`;
}

export function quittanceReference(invoice: Invoice): string {
  return `QUI-${invoice.invoiceNumber}`;
}

export function fxSnapshotFromApplication(
  application: InvoicePaymentApplication,
  settlementCurrencyCode: string
): ReceiptFxSnapshot | null {
  if (
    application.originalAmount == null ||
    !application.originalCurrencyCode ||
    application.appliedRate == null ||
    application.convertedAmount == null
  ) {
    return null;
  }

  return {
    originalAmount: application.originalAmount,
    originalCurrencyCode: application.originalCurrencyCode,
    appliedRate: application.appliedRate,
    convertedAmount: application.convertedAmount,
    settlementCurrencyCode
  };
}

export function isConfirmedPaymentReceiptSource(payment: Payment): boolean {
  return Boolean(payment.paidDate) && (payment.status === "paid" || payment.status === "cancelled");
}

export function paymentReceiptValidity(payment: Payment): ReceiptValidity {
  return payment.status === "paid" ? "valid" : "cancelled";
}

export function buildAllocationLabel(input: {
  payment: Payment;
  application: InvoicePaymentApplication | null;
  invoice: Invoice | null;
}): string {
  if (input.payment.paymentKind === "deposit") {
    return "Garantie locative (hors règlement de loyer)";
  }
  const period = input.invoice?.period ?? "facture ponctuelle";
  if (input.payment.status === "cancelled" && input.invoice) {
    const applied = input.application
      ? ` · ${input.application.appliedAmount.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} ${input.invoice.currencyCode}`
      : "";
    return `Affectation annulée · ${input.invoice.invoiceNumber} · ${period}${applied}`;
  }
  if (!input.application || !input.invoice) {
    return "Non affecté à une facture";
  }
  return `${input.invoice.invoiceNumber} · ${period} · ${input.application.appliedAmount.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} ${input.invoice.currencyCode}`;
}

export function buildPaymentReceiptRecord(input: {
  payment: Payment;
  tenantName: string;
  propertyName: string;
  unitLabel: string;
  application: InvoicePaymentApplication | null;
  invoice: Invoice | null;
}): PaymentReceiptRecord | null {
  if (!isConfirmedPaymentReceiptSource(input.payment) || !input.payment.paidDate) {
    return null;
  }

  return {
    id: paymentReceiptId(input.payment.id),
    kind: "payment",
    reference: paymentReceiptReference(input.payment),
    validity: paymentReceiptValidity(input.payment),
    paymentId: input.payment.id,
    leaseId: input.payment.leaseId,
    tenantId: input.payment.tenantId,
    tenantName: input.tenantName,
    propertyName: input.propertyName,
    unitLabel: input.unitLabel,
    paidDate: input.payment.paidDate,
    amount: input.payment.amount,
    currencyCode: input.payment.currencyCode,
    paymentKind: input.payment.paymentKind,
    paymentKindLabel: paymentKindLabel(input.payment.paymentKind),
    paymentMethodLabel: paymentMethodLabel(input.payment.paymentMethod),
    allocationLabel: buildAllocationLabel({
      payment: input.payment,
      application: input.application,
      invoice: input.invoice
    }),
    invoiceNumber: input.invoice?.invoiceNumber ?? null,
    invoicePeriod: input.invoice?.period ?? paymentPeriodKey(input.payment),
    appliedAmount: input.application?.appliedAmount ?? null,
    fx: input.application && input.invoice
      ? fxSnapshotFromApplication(input.application, input.invoice.currencyCode)
      : null
  };
}

export function quittanceValidity(invoice: Invoice): ReceiptValidity | null {
  if (invoice.status === "paid") {
    return "valid";
  }
  if (invoice.status === "void") {
    return "cancelled";
  }
  return null;
}

export function buildQuittanceRecord(input: {
  invoice: Invoice;
  tenantName: string;
  propertyName: string;
  unitLabel: string;
  applications: readonly InvoicePaymentApplication[];
  cancelledAfterSettlement?: boolean;
  settlementDateFallback?: string | null;
}): QuittanceRecord | null {
  const validity = input.cancelledAfterSettlement
    ? "cancelled"
    : quittanceValidity(input.invoice);
  if (!validity) {
    return null;
  }
  if (validity === "valid" && input.invoice.status !== "paid") {
    return null;
  }

  return {
    id: quittanceId(input.invoice.id),
    kind: "quittance",
    reference: quittanceReference(input.invoice),
    validity,
    invoiceId: input.invoice.id,
    invoiceNumber: input.invoice.invoiceNumber,
    leaseId: input.invoice.leaseId,
    tenantId: input.invoice.tenantId,
    tenantName: input.tenantName,
    propertyName: input.propertyName,
    unitLabel: input.unitLabel,
    period: input.invoice.period,
    paidAt: input.invoice.paidAt ?? input.settlementDateFallback ?? null,
    amount: input.invoice.totalAmount,
    currencyCode: input.invoice.currencyCode,
    fxLines: input.applications
      .map((application) => fxSnapshotFromApplication(application, input.invoice.currencyCode))
      .filter((line): line is ReceiptFxSnapshot => line !== null)
  };
}

export function invoicePeriodKey(invoice: Invoice): string | null {
  return invoice.period;
}

export function paymentPeriodKey(payment: Pick<Payment, "chargePeriod" | "dueDate">): string {
  return payment.chargePeriod ?? payment.dueDate.slice(0, 7);
}

export function paymentMatchesInvoicePeriod(payment: Payment, invoice: Invoice): boolean {
  if (payment.leaseId !== invoice.leaseId) {
    return false;
  }
  if (!invoice.period) {
    return false;
  }
  return paymentPeriodKey(payment) === invoice.period;
}
