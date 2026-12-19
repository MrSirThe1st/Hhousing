import { subtractCurrencyTotals as subtractDomainCurrencyTotals } from "@hhousing/domain";
import type { ExpenseCategory } from "@hhousing/domain";
import { getNow } from "./time";
import type {
  CurrencyTotal,
  ExpenseDataset,
  FinanceFilters,
  FinanceNetMonthlyBucket,
  PropertyFinanceSummary,
  RevenueDataset
} from "./finance-reporting.types";
import type { LoadedFinancialStatement } from "@hhousing/data-access";
import type { ReportingCurrencyConversion } from "@hhousing/domain";

function isIsoDate(value: string | undefined): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function startOfMonthMonthsAgo(monthsAgo: number, now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo, 1))
    .toISOString()
    .slice(0, 10);
}

function endOfCurrentMonth(now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0))
    .toISOString()
    .slice(0, 10);
}

function toCurrencyTotals(summary: Map<string, number>): CurrencyTotal[] {
  return [...summary.entries()]
    .map(([currencyCode, amount]) => ({ currencyCode, amount }))
    .sort((left, right) => left.currencyCode.localeCompare(right.currencyCode, "fr"));
}

function formatMonthLabel(month: string): string {
  const year = Number(month.slice(0, 4));
  const monthIndex = Number(month.slice(5, 7)) - 1;

  return new Intl.DateTimeFormat("fr-FR", {
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  }).format(new Date(Date.UTC(year, monthIndex, 1)));
}

export function normalizeFinanceFilters(
  searchParams: Record<string, string | string[] | undefined> | undefined,
  now: Date = getNow()
): FinanceFilters {
  const propertyValue = searchParams?.propertyId;
  const ownerValue = searchParams?.ownerId;
  const fromValue = searchParams?.from;
  const toValue = searchParams?.to;
  const propertyId = typeof propertyValue === "string" && propertyValue.trim().length > 0 ? propertyValue : null;
  const ownerId = typeof ownerValue === "string" && ownerValue.trim().length > 0 ? ownerValue : null;
  const from = typeof fromValue === "string" && isIsoDate(fromValue) ? fromValue : startOfMonthMonthsAgo(11, now);
  const to = typeof toValue === "string" && isIsoDate(toValue) ? toValue : endOfCurrentMonth(now);

  if (from <= to) {
    return { propertyId, ownerId, from, to };
  }

  return { propertyId, ownerId, from: to, to: from };
}

export function formatCurrencySummary(totals: CurrencyTotal[]): string {
  if (totals.length === 0) {
    return "0";
  }

  return totals
    .map((item) => `${item.amount.toLocaleString("fr-FR")} ${item.currencyCode}`)
    .join(" • ");
}

export function formatExpenseCategory(category: ExpenseCategory): string {
  switch (category) {
    case "maintenance":
      return "Réparations";
    case "utilities":
      return "Utilités";
    case "taxes":
      return "Taxes";
    case "insurance":
      return "Assurance";
    case "supplies":
      return "Fournitures";
    case "payroll":
      return "Paie";
    case "cleaning":
      return "Nettoyage";
    case "security":
      return "Sécurité";
    case "legal":
      return "Juridique";
    case "marketing":
      return "Marketing";
    case "admin":
      return "Administration";
    case "other":
      return "Autre";
    default:
      return category;
  }
}

export function buildFinanceQueryString(
  filters: FinanceFilters,
  extras?: Record<string, string | null | undefined>
): string {
  const params = new URLSearchParams();

  if (filters.propertyId) {
    params.set("propertyId", filters.propertyId);
  }
  if (filters.ownerId) {
    params.set("ownerId", filters.ownerId);
  }

  params.set("from", filters.from);
  params.set("to", filters.to);

  if (extras) {
    for (const [key, value] of Object.entries(extras)) {
      if (typeof value === "string" && value.length > 0) {
        params.set(key, value);
      }
    }
  }

  return params.toString();
}

export function subtractCurrencyTotals(minuend: CurrencyTotal[], subtrahend: CurrencyTotal[]): CurrencyTotal[] {
  return subtractDomainCurrencyTotals(minuend, subtrahend);
}

function toTotalsMap(totals: CurrencyTotal[]): Map<string, number> {
  return new Map(totals.map((item) => [item.currencyCode, item.amount]));
}

export function buildMonthlyNetBuckets(
  revenueDataset: RevenueDataset,
  expenseDataset: ExpenseDataset
): FinanceNetMonthlyBucket[] {
  const monthKeys = new Set<string>([
    ...revenueDataset.monthlyRevenue.map((item) => item.month),
    ...expenseDataset.monthlyExpenses.map((item) => item.month)
  ]);

  return [...monthKeys]
    .sort((left, right) => left.localeCompare(right))
    .map((month) => {
      const revenue = revenueDataset.monthlyRevenue.find((item) => item.month === month);
      const expense = expenseDataset.monthlyExpenses.find((item) => item.month === month);

      return {
        month,
        label: formatMonthLabel(month),
        revenueTotals: revenue?.totals ?? [],
        expenseTotals: expense?.totals ?? [],
        netTotals: subtractCurrencyTotals(revenue?.totals ?? [], expense?.totals ?? [])
      };
    });
}

export function buildPropertyFinanceSummary(
  revenueDataset: RevenueDataset,
  expenseDataset: ExpenseDataset
): PropertyFinanceSummary[] {
  const propertyKeys = new Set<string>([
    ...revenueDataset.propertyRevenue.map((property) => property.propertyId),
    ...expenseDataset.propertyExpenses.map((property) => property.propertyId ?? "general")
  ]);

  return [...propertyKeys]
    .map((propertyKey) => {
      const revenue = revenueDataset.propertyRevenue.find((item) => item.propertyId === propertyKey);
      const expense = expenseDataset.propertyExpenses.find((item) => (item.propertyId ?? "general") === propertyKey);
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
}

function escapeCsvCell(value: string | number | null): string {
  if (value === null) {
    return "";
  }

  const text = String(value);
  if (!text.includes(",") && !text.includes("\n") && !text.includes("\"")) {
    return text;
  }

  return `"${text.replace(/\"/g, '""')}"`;
}

const FINANCE_CSV_WIDTH = 20;

function csvLine(cells: Array<string | number | null>): string {
  const padded = [...cells];
  while (padded.length < FINANCE_CSV_WIDTH) {
    padded.push("");
  }
  return padded.map((cell) => escapeCsvCell(cell)).join(",");
}

function pushCurrencyMetricRows(
  lines: string[],
  section: string,
  scope: string,
  label: string,
  metric: string,
  totals: CurrencyTotal[]
): void {
  if (totals.length === 0) {
    lines.push(csvLine([section, scope, label, metric, "", 0]));
    return;
  }

  for (const total of totals) {
    lines.push(csvLine([section, scope, label, metric, total.currencyCode, total.amount]));
  }
}

function pushConsolidatedMetric(
  lines: string[],
  label: string,
  currency: string,
  amount: number | null
): void {
  lines.push(csvLine(["summary", "portfolio", label, "consolidated", currency, amount ?? ""]));
}

export function buildFinanceReportCsv(
  revenueDataset: RevenueDataset,
  expenseDataset: ExpenseDataset,
  statement?: LoadedFinancialStatement,
  reportingCurrency?: string,
  reportingConversion?: ReportingCurrencyConversion
): string {
  const lines: string[] = [
    [
      "section",
      "scope",
      "label",
      "metric",
      "currency",
      "amount",
      "count",
      "date",
      "unit",
      "category",
      "vendor",
      "payee",
      "note",
      "fx_original_amount",
      "fx_original_currency",
      "fx_applied_rate",
      "fx_converted_amount",
      "fx_rate_at",
      "invoice_remaining",
      "invoice_currency"
    ].join(",")
  ];

  const propertySummary = buildPropertyFinanceSummary(revenueDataset, expenseDataset);
  const monthlySummary = buildMonthlyNetBuckets(revenueDataset, expenseDataset);

  if (reportingCurrency) {
    lines.push(
      csvLine([
        "summary",
        "portfolio",
        "devise_reporting",
        reportingConversion?.available ? "converted" : "unavailable",
        reportingCurrency,
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        reportingConversion?.available
          ? `opening_as_of=${reportingConversion.openingAsOfDate};closing_as_of=${reportingConversion.closingAsOfDate}`
          : "historical_rate_missing"
      ])
    );
  }

  if (reportingConversion) {
    if (reportingConversion.available) {
      pushConsolidatedMetric(lines, "revenus_consolides", reportingConversion.reportingCurrency, reportingConversion.collected);
      pushConsolidatedMetric(lines, "depenses_consolidees", reportingConversion.reportingCurrency, reportingConversion.expenses);
      pushConsolidatedMetric(
        lines,
        "performance_nette_consolidee",
        reportingConversion.reportingCurrency,
        reportingConversion.performanceNet
      );
      pushConsolidatedMetric(
        lines,
        "creances_ouverture_consolidees",
        reportingConversion.reportingCurrency,
        reportingConversion.receivableOpening
      );
      pushConsolidatedMetric(
        lines,
        "creances_cloture_consolidees",
        reportingConversion.reportingCurrency,
        reportingConversion.receivableClosing
      );
      pushConsolidatedMetric(
        lines,
        "cautions_ouverture_consolidees",
        reportingConversion.reportingCurrency,
        reportingConversion.depositsOpening
      );
      pushConsolidatedMetric(
        lines,
        "cautions_cloture_consolidees",
        reportingConversion.reportingCurrency,
        reportingConversion.depositsClosing
      );
    } else {
      lines.push(
        csvLine([
          "summary",
          "portfolio",
          "consolidation",
          "unavailable",
          reportingCurrency ?? reportingConversion.reportingCurrency,
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "historical_rate_missing"
        ])
      );
    }
  }

  pushCurrencyMetricRows(lines, "summary", "portfolio", "revenus", "total", revenueDataset.revenueTotals);
  pushCurrencyMetricRows(lines, "summary", "portfolio", "depenses", "total", expenseDataset.expenseTotals);
  pushCurrencyMetricRows(
    lines,
    "summary",
    "portfolio",
    "performance_nette",
    "total",
    statement?.performanceNet ?? subtractCurrencyTotals(revenueDataset.revenueTotals, expenseDataset.expenseTotals)
  );
  if (statement) {
    pushCurrencyMetricRows(lines, "summary", "portfolio", "creances_ouverture", "total", statement.receivable.opening);
    pushCurrencyMetricRows(lines, "summary", "portfolio", "creances_cloture", "total", statement.receivable.closing);
    pushCurrencyMetricRows(lines, "summary", "portfolio", "cautions_ouverture", "total", statement.deposits.opening);
    pushCurrencyMetricRows(lines, "summary", "portfolio", "cautions_recues", "total", statement.deposits.periodCredits);
    pushCurrencyMetricRows(lines, "summary", "portfolio", "cautions_remboursees", "total", statement.deposits.periodDebits);
    pushCurrencyMetricRows(lines, "summary", "portfolio", "cautions_cloture", "total", statement.deposits.closing);
  } else {
    pushCurrencyMetricRows(
      lines,
      "summary",
      "portfolio",
      "cautions_recues_periode",
      "total",
      revenueDataset.depositIntakeTotals ?? revenueDataset.depositLiabilityTotals
    );
  }

  for (const month of monthlySummary) {
    const totalsByCurrency = new Set([
      ...toTotalsMap(month.revenueTotals).keys(),
      ...toTotalsMap(month.expenseTotals).keys(),
      ...toTotalsMap(month.netTotals).keys()
    ]);

    const revenueMap = toTotalsMap(month.revenueTotals);
    const expenseMap = toTotalsMap(month.expenseTotals);
    const netMap = toTotalsMap(month.netTotals);

    for (const currencyCode of totalsByCurrency) {
      lines.push(csvLine(["monthly", month.month, month.label, "revenus", currencyCode, revenueMap.get(currencyCode) ?? 0]));
      lines.push(csvLine(["monthly", month.month, month.label, "depenses", currencyCode, expenseMap.get(currencyCode) ?? 0]));
      lines.push(csvLine(["monthly", month.month, month.label, "performance_nette", currencyCode, netMap.get(currencyCode) ?? 0]));
    }
  }

  for (const property of propertySummary) {
    const totalsByCurrency = new Set([
      ...toTotalsMap(property.revenueTotals).keys(),
      ...toTotalsMap(property.expenseTotals).keys(),
      ...toTotalsMap(property.netTotals).keys()
    ]);

    const revenueMap = toTotalsMap(property.revenueTotals);
    const expenseMap = toTotalsMap(property.expenseTotals);
    const netMap = toTotalsMap(property.netTotals);

    for (const currencyCode of totalsByCurrency) {
      lines.push(csvLine(["property", property.propertyId ?? "general", property.propertyName, "revenus", currencyCode, revenueMap.get(currencyCode) ?? 0, property.paymentCount]));
      lines.push(csvLine(["property", property.propertyId ?? "general", property.propertyName, "depenses", currencyCode, expenseMap.get(currencyCode) ?? 0, property.expenseCount]));
      lines.push(csvLine(["property", property.propertyId ?? "general", property.propertyName, "performance_nette", currencyCode, netMap.get(currencyCode) ?? 0]));
    }
  }

  for (const payment of revenueDataset.ledger) {
    lines.push(csvLine([
      "revenue_ledger",
      payment.propertyId ?? "unmapped",
      payment.propertyName,
      payment.paymentKind,
      payment.currencyCode,
      payment.amount,
      "",
      payment.paidDate,
      payment.unitNumber,
      "",
      "",
      payment.tenantName,
      [payment.fxMismatch ? "fx_mismatch" : null, payment.note].filter((value): value is string => Boolean(value)).join(" | "),
      payment.originalAmount,
      payment.originalCurrencyCode,
      payment.appliedRate,
      payment.convertedAmount,
      payment.rateSelectedAtIso,
      payment.invoiceRemainingAmount,
      payment.invoiceCurrencyCode
    ]));
  }

  for (const expense of expenseDataset.ledger) {
    lines.push(csvLine([
      "expense_ledger",
      expense.propertyId ?? "general",
      expense.propertyName,
      expense.title,
      expense.currencyCode,
      expense.amount,
      "",
      expense.expenseDate,
      expense.unitLabel,
      expense.category,
      expense.vendorName,
      expense.payeeName,
      expense.note
    ]));
  }

  return lines.join("\n");
}

export { toCurrencyTotals };
