import type {
  ArrearsAgingInvoiceInput,
  Invoice,
  InvoicePaymentApplication,
  LeaseCreditBalance,
  PeriodInvoiceDraftLine
} from "@hhousing/domain";
import type { ListInvoicesFilter } from "@hhousing/api-contracts";

export type PaymentAllocationStatus = "unapplied" | "partially_applied" | "fully_applied";

export type AllocatePaymentUnmatchedReason =
  | "INVOICE_NOT_ISSUED"
  | "CURRENCY_MISMATCH"
  | "FX_RATE_REQUIRED";

export interface SyncInvoiceForPaidPaymentInput {
  organizationId: string;
  paymentId: string;
  leaseId: string;
  tenantId: string;
  amount: number;
  currencyCode: string;
  dueDate: string;
  paidDate: string;
  period: string | null;
  /** When set, allocate to this issued invoice (org-scoped) instead of lease+period lookup. */
  invoiceId?: string | null;
  /** NHO-33: optional rate book id; default = latest applicable as of paidDate. */
  exchangeRateId?: string | null;
  /** NHO-33: operator who selected a non-default applicable rate (audit). */
  rateSelectedByUserId?: string | null;
}

/** NHO-33 FX settlement facts returned on matched cross-currency allocate. */
export interface AllocatePaymentFxSettlement {
  exchangeRateId: string;
  originalAmount: number;
  originalCurrencyCode: string;
  appliedRate: number;
  convertedAmount: number;
  /** Invoice currency — tenant_payment should post in this currency for convertedAmount. */
  settlementCurrencyCode: string;
  /** True when operator explicitly passed exchangeRateId (audit fields set). */
  rateExplicitlySelected: boolean;
}

/** NHO-31: matched allocation against an issued invoice. */
export interface AllocatePaymentMatchedResult {
  unmatched: false;
  invoice: Invoice;
  appliedAmount: number;
  creditCreatedAmount: number;
  /** NHO-32: lease credit consumed against remaining balance before payment apply. */
  creditConsumedAmount: number;
  allocationStatus: PaymentAllocationStatus;
  /** NHO-33: present when payment currency ≠ invoice currency and FX applied. */
  fx?: AllocatePaymentFxSettlement | null;
}

/** NHO-31: payment stays paid but is not applied to an invoice (no forge). */
export interface AllocatePaymentUnmatchedResult {
  unmatched: true;
  invoice: null;
  appliedAmount: 0;
  creditCreatedAmount: 0;
  creditConsumedAmount: 0;
  allocationStatus: "unapplied";
  reason: AllocatePaymentUnmatchedReason;
}

export interface ReversePaymentApplicationOutput {
  invoice: Invoice | null;
  reversedAmount: number;
  /** When invoice was already void (apps unwound), credit clawed back instead. */
  creditReducedAmount: number;
}

export type SyncInvoiceForPaidPaymentOutput =
  | AllocatePaymentMatchedResult
  | AllocatePaymentUnmatchedResult;

/** Alias for NHO-31 allocate entry point (same shape as sync). */
export type AllocatePaymentToInvoiceInput = SyncInvoiceForPaidPaymentInput;
export type AllocatePaymentToInvoiceOutput = SyncInvoiceForPaidPaymentOutput;

export interface InvoiceDetailRecord {
  invoice: Invoice;
  applications: InvoicePaymentApplication[];
  creditBalance: LeaseCreditBalance | null;
}

/** Requires migration 0073 (invoice_line_items + ledger_charge_event_id). */
export interface IssueInvoiceInput {
  organizationId: string;
  leaseId: string;
  period: string;
  issueDate: string;
  dueDate: string;
  currencyCode: string;
  totalAmount: number;
  lines: readonly PeriodInvoiceDraftLine[];
  createLedgerPublicId: () => string;
  createdByUserId?: string | null;
}

export interface IssueInvoiceOutput {
  invoice: Invoice;
  legacyChargeLinked: boolean;
  ledgerChargeEventId: number | null;
}

export interface LegacyPeriodChargeLink {
  ledgerEventId: number;
  paymentId: string | null;
  amount: number;
  currencyCode: string;
  categoryCode: string;
}

export interface InvoiceRepository {
  listInvoices(filter: ListInvoicesFilter): Promise<Invoice[]>;
  listLeaseCreditBalances(organizationId: string): Promise<LeaseCreditBalance[]>;
  /**
   * NHO-35: open invoice rows (issued/partial with remaining > 0) for arrears aging.
   */
  listOpenInvoiceArrears(
    organizationId: string,
    options?: { leaseIds?: readonly string[] | null }
  ): Promise<ArrearsAgingInvoiceInput[]>;
  getInvoiceById(invoiceId: string, organizationId: string): Promise<Invoice | null>;
  getInvoiceDetail(invoiceId: string, organizationId: string): Promise<InvoiceDetailRecord | null>;
  /** Read-only applications for receipt derivation. Does not post ledger rows. */
  listInvoicePaymentApplications(organizationId: string): Promise<InvoicePaymentApplication[]>;
  getInvoicePaymentApplicationByPaymentId(
    paymentId: string,
    organizationId: string
  ): Promise<InvoicePaymentApplication | null>;
  /**
   * NHO-32: void invoice — unwind applications, credit amount_paid, zero balances,
   * void invoice-owned ledger charge + applied payment settlement posts (voidEntry).
   * SQL assumes migration 0073 columns when present.
   */
  voidInvoice(invoiceId: string, organizationId: string, reason: string): Promise<{ invoice: Invoice; creditAdjustedAmount: number } | null>;
  /**
   * NHO-31: allocate a paid receipt to an issued invoice (or mark unmatched).
   * Does not invent invoices with total_amount = payment.amount.
   * Prefer allocatePaymentToInvoice; kept for existing mark-paid / PawaPay callers.
   * NHO-32: consumes available lease credit before applying the payment.
   */
  syncInvoiceForPaidPayment(input: SyncInvoiceForPaidPaymentInput): Promise<SyncInvoiceForPaidPaymentOutput>;
  /**
   * NHO-31 allocate-to-issued. Same implementation as syncInvoiceForPaidPayment.
   */
  allocatePaymentToInvoice(input: AllocatePaymentToInvoiceInput): Promise<AllocatePaymentToInvoiceOutput>;
  /**
   * NHO-32: reverse a payment's invoice application (or claw back void-created credit).
   * Used by payment cancel before ops cancel + ledger void.
   */
  reversePaymentApplication(
    paymentId: string,
    organizationId: string
  ): Promise<ReversePaymentApplicationOutput>;
  /**
   * NHO-30 issue-before-collect. Depends on prepared migration 0073
   * (invoice_line_items, ledger_charge_event_id, legacy_charge_linked).
   * Marc must apply 0073+ before production deploy of this path.
   */
  issueInvoice(input: IssueInvoiceInput): Promise<IssueInvoiceOutput>;
  findLegacyPeriodCharge(
    organizationId: string,
    leaseId: string,
    period: string
  ): Promise<LegacyPeriodChargeLink | null>;
  markInvoiceEmailSent(invoiceId: string, organizationId: string): Promise<void>;
  markInvoiceEmailFailed(invoiceId: string, organizationId: string, errorMessage: string): Promise<void>;
}
