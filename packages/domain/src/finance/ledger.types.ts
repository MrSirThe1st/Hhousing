export type LedgerEntryType = "charge" | "payment" | "liability_movement" | "adjustment";

export type LedgerCategoryCode =
  | "rent_charge"
  | "prorated_rent_charge"
  | "fee_charge"
  | "penalty_charge"
  | "damage_charge"
  | "cleaning_charge"
  | "tenant_payment"
  | "deposit_received"
  | "deposit_refund"
  | "credit_adjustment"
  | "writeoff_adjustment"
  | "other_adjustment"
  | "liability_correction"
  | "operating_expense_charge"
  | "fx_gain"
  | "fx_loss";

export type LedgerAccountCode = "tenant_receivable" | "deposit_liability" | "operating_expense";

export type LedgerDirection = "debit" | "credit";

export type LedgerEntryStatus = "posted" | "voided";

export interface PostLedgerEntryInput {
  publicId: string;
  organizationId: string;
  leaseId?: string | null;
  tenantId?: string | null;
  paymentId?: string | null;
  sourceType?: string | null;
  sourceId?: string | null;
  entryType: LedgerEntryType;
  categoryCode: LedgerCategoryCode;
  accountCode: LedgerAccountCode;
  /** Required only for caller_supplied categories (manual adjustments). */
  direction?: LedgerDirection;
  amount: number;
  currencyCode: string;
  effectiveDate: string;
  reasonCode?: string | null;
  reasonText?: string | null;
  createdByUserId?: string | null;
}

export interface PostLedgerBatchInput {
  organizationId: string;
  entries: readonly PostLedgerEntryInput[];
}

export interface PostedLedgerEntry {
  ledgerEventId: number;
  publicId: string;
  organizationId: string;
  leaseId: string | null;
  tenantId: string | null;
  paymentId: string | null;
  sourceType: string | null;
  sourceId: string | null;
  entryType: LedgerEntryType;
  categoryCode: LedgerCategoryCode;
  accountCode: LedgerAccountCode;
  direction: LedgerDirection;
  amount: number;
  currencyCode: string;
  effectiveDate: string;
  status: LedgerEntryStatus;
  reasonCode: string | null;
  reasonText: string | null;
  createdByUserId: string | null;
  createdAtIso: string;
}

export interface LeaseLedgerBalance {
  leaseId: string;
  organizationId: string;
  currencyCode: string;
  /** Debits minus credits on tenant_receivable (posted entries). */
  receivableBalance: number;
}

export interface DepositLiabilityBalance {
  leaseId: string | null;
  organizationId: string;
  currencyCode: string;
  /** Credits minus debits on deposit_liability (posted entries). */
  liabilityBalance: number;
}

export interface ReconciliationResult {
  match: boolean;
  operationalAmount: number;
  ledgerAmount: number;
  difference: number;
  epsilon: number;
}

/** Trigger that decides which ledger post a payment lifecycle event should produce. */
export type PaymentLedgerPostTrigger = "create" | "mark_paid";

export interface MapPaymentKindToLedgerPostInput {
  paymentKind: "rent" | "deposit" | "prorated_rent" | "fee" | "other";
  trigger: PaymentLedgerPostTrigger;
  /** Payment status at the time of the trigger. */
  status: "pending" | "paid" | "overdue" | "cancelled";
}

export interface LedgerPostMapping {
  entryType: LedgerEntryType;
  categoryCode: LedgerCategoryCode;
  accountCode: LedgerAccountCode;
  direction: LedgerDirection;
}
