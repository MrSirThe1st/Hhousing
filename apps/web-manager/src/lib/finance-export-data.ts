import { createFinanceLedgerRepo, createRepositoryFromEnv } from "../app/api/shared";
import type { MembershipAuthSession } from "@hhousing/api-contracts";
import type { ExpenseCategory } from "@hhousing/domain";
import type {
  ExpenseDataset,
  ExpenseLedgerEntry,
  FinanceFilters,
  FinanceMonthlyBucket,
  RevenueDataset,
  RevenueLedgerEntry
} from "./finance-reporting.types";
import { normalizeFinanceFilters } from "./finance-reporting";

const PAGE_LIMIT = 50;
const MAX_EXPORT_PAGES = 20; // hard cap: 1000 ledger rows

function formatMonthLabel(month: string): string {
  const year = Number(month.slice(0, 4));
  const monthIndex = Number(month.slice(5, 7)) - 1;
  return new Intl.DateTimeFormat("fr-FR", {
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  }).format(new Date(Date.UTC(year, monthIndex, 1)));
}

function asExpenseCategory(value: string | null): ExpenseCategory {
  return (value ?? "other") as ExpenseCategory;
}

export async function loadFinanceExportDatasets(
  session: MembershipAuthSession,
  searchParams: Record<string, string | string[] | undefined> | undefined
): Promise<{ filters: FinanceFilters; revenueDataset: RevenueDataset; expenseDataset: ExpenseDataset }> {
  const filters = normalizeFinanceFilters(searchParams);
  const ledger = createFinanceLedgerRepo();
  const propertyRepo = createRepositoryFromEnv();
  if (!propertyRepo.success) {
    throw new Error(propertyRepo.error);
  }

  const financeFilters = {
    organizationId: session.organizationId,
    from: filters.from,
    to: filters.to,
    propertyId: filters.propertyId
  };

  const [collected, depositActivity, expenseSummary, propertyOptions, propertyUnitOptions] =
    await Promise.all([
      ledger.sumCollectedRevenue(financeFilters),
      ledger.sumDepositLiabilityActivity(financeFilters),
      ledger.sumOperatingExpenses(financeFilters),
      propertyRepo.data.listPropertyOptions(session.organizationId),
      propertyRepo.data.listPropertyUnitOptions(session.organizationId)
    ]);

  const revenueLedger: RevenueLedgerEntry[] = [];
  let revenueCursor: string | null = null;
  for (let pageIndex = 0; pageIndex < MAX_EXPORT_PAGES; pageIndex += 1) {
    const page = await ledger.listRevenueLedgerPage({
      ...financeFilters,
      limit: PAGE_LIMIT,
      cursor: revenueCursor
    });
    revenueLedger.push(
      ...page.rows.map((row) => ({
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
        note: row.note
      }))
    );
    revenueCursor = page.nextCursor;
    if (!revenueCursor) break;
  }

  const expenseLedger: ExpenseLedgerEntry[] = [];
  let expenseCursor: string | null = null;
  for (let pageIndex = 0; pageIndex < MAX_EXPORT_PAGES; pageIndex += 1) {
    const page = await ledger.listExpenseLedgerPage({
      ...financeFilters,
      limit: PAGE_LIMIT,
      cursor: expenseCursor
    });
    expenseLedger.push(
      ...page.rows.map((row) => ({
        expenseId: row.expenseId ?? row.publicId,
        propertyId: row.propertyId,
        propertyName: row.propertyName,
        unitId: row.unitId,
        unitLabel: row.unitLabel,
        title: row.title,
        category: asExpenseCategory(row.category),
        vendorName: row.vendorName,
        payeeName: row.payeeName,
        expenseDate: row.expenseDate,
        currencyCode: row.currencyCode,
        amount: row.amount,
        note: row.note
      }))
    );
    expenseCursor = page.nextCursor;
    if (!expenseCursor) break;
  }

  const monthlyRevenue: FinanceMonthlyBucket[] = collected.monthlyRevenue.map((item) => ({
    month: item.month,
    label: formatMonthLabel(item.month),
    totals: item.totals
  }));
  const monthlyExpenses: FinanceMonthlyBucket[] = expenseSummary.monthlyExpenses.map((item) => ({
    month: item.month,
    label: formatMonthLabel(item.month),
    totals: item.totals
  }));

  const revenueDataset: RevenueDataset = {
    filters,
    propertyOptions,
    revenueTotals: collected.revenueTotals,
    depositLiabilityTotals: depositActivity.depositLiabilityTotals,
    monthlyRevenue,
    propertyRevenue: collected.propertyRevenue,
    ledger: revenueLedger,
    recordedPaymentCount: collected.recordedPaymentCount,
    recordedDepositCount: depositActivity.recordedDepositCount
  };

  const expenseDataset: ExpenseDataset = {
    filters,
    propertyOptions,
    propertyUnitOptions,
    expenseTotals: expenseSummary.totals,
    monthlyExpenses,
    propertyExpenses: expenseSummary.propertyExpenses.map((item) => ({
      propertyId: item.propertyId,
      propertyName: item.propertyName,
      expenseCount: item.entryCount,
      totals: item.totals
    })),
    ledger: expenseLedger,
    recordedExpenseCount: expenseSummary.recordedExpenseCount
  };

  return { filters, revenueDataset, expenseDataset };
}
