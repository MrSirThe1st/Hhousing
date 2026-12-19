import { createFinanceLedgerRepo } from "../app/api/shared";
import { resolveManagerLedgerFilters } from "./load-manager-financial-report";
import type { MembershipAuthSession } from "@hhousing/api-contracts";
import type {
  CurrencyTotal,
  FinanceFilters,
  FinanceMonthlyBucket,
  FinanceOwnerOption,
  FinancePropertyOption,
  PropertyRevenueSummary,
  RevenueDataset,
  RevenueLedgerEntry
} from "./finance-reporting.types";
import { normalizeFinanceFilters } from "./finance-reporting";

const PAGE_LIMIT = 50;

function formatMonthLabel(month: string): string {
  const year = Number(month.slice(0, 4));
  const monthIndex = Number(month.slice(5, 7)) - 1;
  return new Intl.DateTimeFormat("fr-FR", {
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  }).format(new Date(Date.UTC(year, monthIndex, 1)));
}

export type RevenuesPageData = RevenueDataset & {
  nextCursor: string | null;
  ownerOptions: FinanceOwnerOption[];
  /** True when ledger returned no collected rows for the filter window. */
  ledgerEmpty: boolean;
};

export async function loadRevenuesPageData(
  session: MembershipAuthSession,
  searchParams: Record<string, string | string[] | undefined> | undefined
): Promise<RevenuesPageData> {
  const filters = normalizeFinanceFilters(searchParams);
  const cursorValue = searchParams?.cursor;
  const cursor = typeof cursorValue === "string" && cursorValue.length > 0 ? cursorValue : null;

  const ledger = createFinanceLedgerRepo();
  const scope = await resolveManagerLedgerFilters(session, filters);
  const financeFilters = scope.ledgerFilters;

  const [collected, depositActivity, page] = await Promise.all([
    ledger.sumCollectedRevenue(financeFilters),
    ledger.sumDepositLiabilityActivity(financeFilters),
    ledger.listRevenueLedgerPage({
      ...financeFilters,
      limit: PAGE_LIMIT,
      cursor
    })
  ]);

  const monthlyRevenue: FinanceMonthlyBucket[] = collected.monthlyRevenue.map((item) => ({
    month: item.month,
    label: formatMonthLabel(item.month),
    totals: item.totals
  }));

  const propertyRevenue: PropertyRevenueSummary[] = collected.propertyRevenue;
  const ledgerRows: RevenueLedgerEntry[] = page.rows.map((row) => ({
    paymentId: row.paymentId ?? row.publicId,
    propertyId: row.propertyId,
    propertyName: row.propertyName,
    unitNumber: row.unitNumber,
    tenantName: row.tenantName,
    paidDate: row.paidDate,
    dueDate: row.dueDate,
    paymentKind: row.paymentKind,
    currencyCode: row.currencyCode,
        amount: row.amount,
        note: row.note,
        originalAmount: row.originalAmount,
        originalCurrencyCode: row.originalCurrencyCode,
        appliedRate: row.appliedRate,
        exchangeRateId: row.exchangeRateId,
        convertedAmount: row.convertedAmount,
        rateSelectedAtIso: row.rateSelectedAtIso,
        invoiceRemainingAmount: row.invoiceRemainingAmount,
        invoiceCurrencyCode: row.invoiceCurrencyCode,
        fxMismatch:
          Boolean(row.originalCurrencyCode) &&
          row.originalCurrencyCode !== row.currencyCode &&
          row.appliedRate === null
      }));
  const typedPropertyOptions: FinancePropertyOption[] = scope.propertyOptions;
  const revenueTotals: CurrencyTotal[] = collected.revenueTotals;
  const depositLiabilityTotals: CurrencyTotal[] = depositActivity.depositLiabilityTotals;

  return {
    filters,
    propertyOptions: typedPropertyOptions,
    ownerOptions: scope.ownerOptions,
    revenueTotals,
    depositLiabilityTotals,
    monthlyRevenue,
    propertyRevenue,
    ledger: ledgerRows,
    recordedPaymentCount: collected.recordedPaymentCount,
    recordedDepositCount: depositActivity.recordedDepositCount,
    nextCursor: page.nextCursor,
    ledgerEmpty:
      collected.recordedPaymentCount === 0 && depositActivity.recordedDepositCount === 0
  };
}
