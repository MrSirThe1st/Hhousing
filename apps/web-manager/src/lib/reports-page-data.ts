import type { MembershipAuthSession } from "@hhousing/api-contracts";
import type {
  CurrencyTotal,
  ExpenseDataset,
  FinanceFilters,
  FinanceMonthlyBucket,
  FinanceOwnerOption,
  FinancePropertyOption,
  PropertyExpenseSummary,
  PropertyFinanceSummary,
  PropertyRevenueSummary,
  RevenueDataset
} from "./finance-reporting.types";
import { subtractCurrencyTotals } from "./finance-reporting";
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

export type ReportsPageData = {
  filters: FinanceFilters;
  propertyOptions: FinancePropertyOption[];
  ownerOptions: FinanceOwnerOption[];
  reportingCurrency: string;
  statement: LoadedFinancialStatement;
  reportingConversion: ReportingCurrencyConversion;
  revenueDataset: Pick<
    RevenueDataset,
    "revenueTotals" | "depositLiabilityTotals" | "depositIntakeTotals" | "monthlyRevenue" | "propertyRevenue"
  >;
  expenseDataset: Pick<
    ExpenseDataset,
    "expenseTotals" | "monthlyExpenses" | "propertyExpenses"
  >;
  netTotals: CurrencyTotal[];
  propertySummary: PropertyFinanceSummary[];
  ledgerEmpty: boolean;
};

export async function loadReportsPageData(
  session: MembershipAuthSession,
  searchParams: Record<string, string | string[] | undefined> | undefined
): Promise<ReportsPageData> {
  const report = await loadManagerFinancialReport(session, searchParams);
  const revenueSummary = report.statement.collectedSummary;
  const expenseSummary = report.statement.expenseSummary;

  const monthlyRevenue: FinanceMonthlyBucket[] = revenueSummary.monthlyRevenue.map((item) => ({
    month: item.month,
    label: formatMonthLabel(item.month),
    totals: item.totals
  }));
  const monthlyExpenses: FinanceMonthlyBucket[] = expenseSummary.monthlyExpenses.map((item) => ({
    month: item.month,
    label: formatMonthLabel(item.month),
    totals: item.totals
  }));

  const propertyRevenue: PropertyRevenueSummary[] = revenueSummary.propertyRevenue;
  const propertyExpenses: PropertyExpenseSummary[] = expenseSummary.propertyExpenses.map((item) => ({
    propertyId: item.propertyId,
    propertyName: item.propertyName,
    expenseCount: item.entryCount,
    totals: item.totals
  }));

  const propertyKeys = new Set<string>([
    ...propertyRevenue.map((property) => property.propertyId),
    ...propertyExpenses.map((property) => property.propertyId ?? "general")
  ]);

  const propertySummary: PropertyFinanceSummary[] = [...propertyKeys]
    .map((propertyKey) => {
      const revenue = propertyRevenue.find((item) => item.propertyId === propertyKey);
      const expense = propertyExpenses.find((item) => (item.propertyId ?? "general") === propertyKey);
      const propertyId = propertyKey === "general" ? null : propertyKey;
      return {
        propertyId,
        propertyName: revenue?.propertyName ?? expense?.propertyName ?? "Organisation générale",
        paymentCount: revenue?.paymentCount ?? 0,
        expenseCount: expense?.expenseCount ?? 0,
        revenueTotals: revenue?.totals ?? [],
        expenseTotals: expense?.totals ?? [],
        netTotals: subtractCurrencyTotals(revenue?.totals ?? [], expense?.totals ?? [])
      };
    })
    .sort((left, right) => left.propertyName.localeCompare(right.propertyName, "fr"));

  return {
    filters: report.filters,
    propertyOptions: report.propertyOptions,
    ownerOptions: report.ownerOptions,
    reportingCurrency: report.reportingCurrency,
    statement: report.statement,
    reportingConversion: report.reportingConversion,
    revenueDataset: {
      revenueTotals: report.statement.collected,
      depositLiabilityTotals: report.statement.deposits.closing,
      depositIntakeTotals: report.statement.deposits.periodCredits,
      monthlyRevenue,
      propertyRevenue
    },
    expenseDataset: {
      expenseTotals: report.statement.expenses,
      monthlyExpenses,
      propertyExpenses
    },
    netTotals: report.statement.performanceNet,
    propertySummary,
    ledgerEmpty:
      revenueSummary.recordedPaymentCount === 0 && expenseSummary.recordedExpenseCount === 0
  };
}
