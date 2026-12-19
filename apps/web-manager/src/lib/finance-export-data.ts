import { createRepositoryFromEnv } from "../app/api/shared";
import type { MembershipAuthSession } from "@hhousing/api-contracts";
import type {
  ExpenseDataset,
  FinanceFilters,
  FinanceMonthlyBucket,
  RevenueDataset
} from "./finance-reporting.types";
import { loadManagerFinancialReport } from "./load-manager-financial-report";
import type { LoadedFinancialStatement } from "@hhousing/data-access";
import type { ReportingCurrencyConversion } from "@hhousing/domain";

function formatMonthLabel(month: string): string {
  const year = Number(month.slice(0, 4));
  const monthIndex = Number(month.slice(5, 7)) - 1;
  return new Intl.DateTimeFormat("fr-FR", {
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  }).format(new Date(Date.UTC(year, monthIndex, 1)));
}

export async function loadFinanceExportDatasets(
  session: MembershipAuthSession,
  searchParams: Record<string, string | string[] | undefined> | undefined
): Promise<{
  filters: FinanceFilters;
  reportingCurrency: string;
  statement: LoadedFinancialStatement;
  reportingConversion: ReportingCurrencyConversion;
  revenueDataset: RevenueDataset;
  expenseDataset: ExpenseDataset;
}> {
  const report = await loadManagerFinancialReport(session, searchParams, { includeLedger: true });
  const propertyRepo = createRepositoryFromEnv();
  if (!propertyRepo.success) {
    throw new Error(propertyRepo.error);
  }

  const propertyUnitOptions = await propertyRepo.data.listPropertyUnitOptions(session.organizationId);
  const collected = report.statement.collectedSummary;
  const expenseSummary = report.statement.expenseSummary;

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
    filters: report.filters,
    propertyOptions: report.propertyOptions,
    ownerOptions: report.ownerOptions,
    reportingCurrency: report.reportingCurrency,
    revenueTotals: report.statement.collected,
    depositLiabilityTotals: report.statement.deposits.closing,
    depositIntakeTotals: report.statement.deposits.periodCredits,
    monthlyRevenue,
    propertyRevenue: collected.propertyRevenue,
    ledger: report.revenueLedger,
    recordedPaymentCount: collected.recordedPaymentCount,
    recordedDepositCount: 0
  };

  const expenseDataset: ExpenseDataset = {
    filters: report.filters,
    propertyOptions: report.propertyOptions,
    propertyUnitOptions,
    expenseTotals: report.statement.expenses,
    monthlyExpenses,
    propertyExpenses: expenseSummary.propertyExpenses.map((item) => ({
      propertyId: item.propertyId,
      propertyName: item.propertyName,
      expenseCount: item.entryCount,
      totals: item.totals
    })),
    ledger: report.expenseLedger,
    recordedExpenseCount: expenseSummary.recordedExpenseCount
  };

  return {
    filters: report.filters,
    reportingCurrency: report.reportingCurrency,
    statement: report.statement,
    reportingConversion: report.reportingConversion,
    revenueDataset,
    expenseDataset
  };
}
