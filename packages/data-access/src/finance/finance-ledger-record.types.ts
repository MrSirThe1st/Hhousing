import type {
  DepositLiabilityBalance,
  LedgerCategoryCode,
  LeaseLedgerBalance,
  PaymentKind,
  PostedLedgerEntry,
  PostLedgerBatchInput,
  PostLedgerEntryInput
} from "@hhousing/domain";

export interface LedgerCurrencyTotal {
  currencyCode: string;
  amount: number;
}

export interface LedgerReportFilters {
  organizationId: string;
  from: string;
  to: string;
  propertyId?: string | null;
  /** Owner or multi-property scope. Empty array matches nothing. */
  propertyIds?: readonly string[] | null;
  /** Optional lease scope (owner portal / move-out). */
  leaseIds?: readonly string[] | null;
  /** When false, org-general expenses (null property) are excluded. Default true. */
  includeOrgGeneralExpenses?: boolean;
}

export type LedgerAsOfComparison = "lt" | "lte";

export interface LedgerAsOfFilters {
  organizationId: string;
  asOf: string;
  comparison: LedgerAsOfComparison;
  propertyId?: string | null;
  propertyIds?: readonly string[] | null;
  leaseIds?: readonly string[] | null;
}

export interface LedgerPeriodMovementTotals {
  debits: LedgerCurrencyTotal[];
  credits: LedgerCurrencyTotal[];
}

export interface LedgerPropertyAggregate {
  propertyId: string | null;
  propertyName: string;
  entryCount: number;
  totals: LedgerCurrencyTotal[];
}

export interface LedgerMonthlyAggregate {
  month: string;
  totals: LedgerCurrencyTotal[];
}

export interface SumCollectedRevenueResult {
  revenueTotals: LedgerCurrencyTotal[];
  recordedPaymentCount: number;
  propertyRevenue: Array<{
    propertyId: string;
    propertyName: string;
    paymentCount: number;
    totals: LedgerCurrencyTotal[];
  }>;
  monthlyRevenue: LedgerMonthlyAggregate[];
}

export interface SumDepositLiabilityActivityResult {
  depositLiabilityTotals: LedgerCurrencyTotal[];
  recordedDepositCount: number;
}

export interface SumOperatingExpensesResult {
  totals: LedgerCurrencyTotal[];
  recordedExpenseCount: number;
  propertyExpenses: LedgerPropertyAggregate[];
  monthlyExpenses: LedgerMonthlyAggregate[];
}

export interface RevenueLedgerPageRow {
  ledgerEventId: number;
  publicId: string;
  paymentId: string | null;
  propertyId: string | null;
  propertyName: string;
  unitNumber: string;
  tenantName: string;
  paidDate: string;
  dueDate: string;
  paymentKind: PaymentKind;
  categoryCode: LedgerCategoryCode;
  currencyCode: string;
  amount: number;
  note: string | null;
  originalAmount: number | null;
  originalCurrencyCode: string | null;
  appliedRate: number | null;
  exchangeRateId: string | null;
  convertedAmount: number | null;
  rateSelectedAtIso: string | null;
  invoiceRemainingAmount: number | null;
  invoiceCurrencyCode: string | null;
}

export interface ListRevenueLedgerPageInput extends LedgerReportFilters {
  limit: number;
  cursor?: string | null;
}

export interface ListRevenueLedgerPageResult {
  rows: RevenueLedgerPageRow[];
  nextCursor: string | null;
}

export interface LedgerExpensePageRow {
  ledgerEventId: number;
  publicId: string;
  expenseId: string | null;
  propertyId: string | null;
  propertyName: string;
  unitId: string | null;
  unitLabel: string | null;
  title: string;
  category: string | null;
  vendorName: string | null;
  payeeName: string | null;
  expenseDate: string;
  currencyCode: string;
  amount: number;
  note: string | null;
}

export interface ListExpenseLedgerPageInput extends LedgerReportFilters {
  limit: number;
  cursor?: string | null;
}

export interface ListExpenseLedgerPageResult {
  rows: LedgerExpensePageRow[];
  nextCursor: string | null;
}

export interface VoidLedgerEntryInput {
  organizationId: string;
  ledgerEventId: number;
  reasonCode?: string | null;
  reasonText?: string | null;
  voidedByUserId?: string | null;
}

export interface ReversePostedEntryInput {
  organizationId: string;
  ledgerEventId: number;
  createPublicId: () => string;
  reasonCode?: string | null;
  reasonText?: string | null;
  createdByUserId?: string | null;
  /** Effective date for the reversing entry; defaults to original effective_date. */
  effectiveDate?: string;
}

export interface FinanceLedgerRepository {
  postEntry(input: PostLedgerEntryInput): Promise<PostedLedgerEntry>;

  /** Transactional batch post; all entries must share input.organizationId. */
  postEntries(input: PostLedgerBatchInput): Promise<PostedLedgerEntry[]>;

  findBySource(
    organizationId: string,
    sourceType: string,
    sourceId: string
  ): Promise<PostedLedgerEntry[]>;

  /** Exact source_id or prefix match (e.g. invoice charge lines `{id}:charge:%`). */
  findBySourcePrefix(
    organizationId: string,
    sourceType: string,
    sourceIdPrefix: string
  ): Promise<PostedLedgerEntry[]>;

  findPostedByPaymentId(
    organizationId: string,
    paymentId: string
  ): Promise<PostedLedgerEntry[]>;

  getLatestEventId(organizationId: string): Promise<number | null>;

  sumLeaseReceivableBalance(
    organizationId: string,
    leaseId: string,
    currencyCode?: string
  ): Promise<LeaseLedgerBalance | null>;

  sumDepositLiabilityBalance(
    organizationId: string,
    leaseId: string | null,
    currencyCode?: string
  ): Promise<DepositLiabilityBalance | null>;

  /** Outstanding deposit liability by currency (credits − debits, posted only). */
  sumOrgDepositLiabilityBalance(
    organizationId: string,
    options?: { leaseIds?: readonly string[] | null; currencyCode?: string | null }
  ): Promise<LedgerCurrencyTotal[]>;

  /** Signed posted tenant_receivable as of a date, grouped by currency. */
  sumReceivableBalancesAsOf(filters: LedgerAsOfFilters): Promise<LedgerCurrencyTotal[]>;

  /** Posted tenant_receivable debit/credit movements in the inclusive period. */
  sumReceivablePeriodMovements(
    filters: LedgerReportFilters
  ): Promise<LedgerPeriodMovementTotals>;

  /** Signed posted deposit_liability as of a date, grouped by currency. */
  sumDepositLiabilityBalancesAsOf(filters: LedgerAsOfFilters): Promise<LedgerCurrencyTotal[]>;

  /** Posted deposit_liability credit/debit movements in the inclusive period. */
  sumDepositLiabilityPeriodMovements(
    filters: LedgerReportFilters
  ): Promise<LedgerPeriodMovementTotals>;

  listEntriesUpToEventId(
    organizationId: string,
    upToEventId: number,
    options?: { leaseId?: string }
  ): Promise<PostedLedgerEntry[]>;

  /**
   * Mark a posted entry voided. Balances ignore voided rows.
   * Frees the posted-source idempotency slot so a replacement may be posted.
   */
  voidEntry(input: VoidLedgerEntryInput): Promise<PostedLedgerEntry>;

  /**
   * Post a reversing opposite-effect entry with source_id
   * `{originalSourceId}:void:{publicId}` (keeps the original posted for audit
   * when reverse is used instead of void). Natural reverse category pairs are
   * used where direction_policy would block a same-category flip.
   */
  reversePostedEntry(input: ReversePostedEntryInput): Promise<PostedLedgerEntry>;

  /** Posted tenant_payment credits in range (never deposit categories). */
  sumCollectedRevenue(filters: LedgerReportFilters): Promise<SumCollectedRevenueResult>;

  /** Posted deposit_received credits in range (period intake UX). */
  sumDepositLiabilityActivity(
    filters: LedgerReportFilters
  ): Promise<SumDepositLiabilityActivityResult>;

  /** Posted operating_expense_charge debits in range. */
  sumOperatingExpenses(filters: LedgerReportFilters): Promise<SumOperatingExpensesResult>;

  listRevenueLedgerPage(
    input: ListRevenueLedgerPageInput
  ): Promise<ListRevenueLedgerPageResult>;

  listExpenseLedgerPage(
    input: ListExpenseLedgerPageInput
  ): Promise<ListExpenseLedgerPageResult>;

  /** Dashboard paid KPI: tenant_payment credits in [monthStart, monthEndExclusive). */
  sumDashboardCollectedInPeriod(
    organizationId: string,
    currencyCode: string,
    monthStart: string,
    monthEndExclusive: string
  ): Promise<number>;

  /** Dashboard trend collected series from tenant_payment credits by month. */
  sumDashboardCollectedByMonth(
    organizationId: string,
    currencyCode: string,
    fromDate: string,
    toDateExclusive: string
  ): Promise<Array<{ month: string; collectedAmount: number }>>;
}
