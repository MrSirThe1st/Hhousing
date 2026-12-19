import type { LoadedFinancialStatement } from "@hhousing/data-access";
import type { ReportingCurrencyConversion } from "@hhousing/domain";
import type { ExpenseLedgerEntry, RevenueLedgerEntry } from "../finance-reporting.types";
function escapeCsv(value: string): string {
  if (value.includes(",") || value.includes("\"") || value.includes("\n")) {
    return `"${value.replace(/\"/g, "\"\"")}"`;
  }
  return value;
}

function pushTotals(lines: string[], label: string, totals: LoadedFinancialStatement["collected"]): void {
  if (totals.length === 0) {
    lines.push(["summary", label, "", "0"].map(escapeCsv).join(","));
    return;
  }
  for (const total of totals) {
    lines.push(["summary", label, total.currencyCode, String(total.amount)].map(escapeCsv).join(","));
  }
}

export function buildOwnerStatementCsv(input: {
  from: string;
  to: string;
  reportingCurrency: string;
  statement: LoadedFinancialStatement;
  reportingConversion?: ReportingCurrencyConversion;
  revenueLedger: RevenueLedgerEntry[];
  expenseLedger: ExpenseLedgerEntry[];
}): string {
  const lines = [
    ["section", "label", "currency", "amount", "date", "property", "fx_original", "fx_rate", "fx_converted", "fx_at", "invoice_remaining", "invoice_currency", "note"]
      .map(escapeCsv)
      .join(",")
  ];

  lines.push(["summary", "periode", "", `${input.from}/${input.to}`].map(escapeCsv).join(","));
  lines.push(
    [
      "summary",
      "devise_reporting",
      input.reportingCurrency,
      input.reportingConversion?.available ? "converted" : "unavailable"
    ]
      .map(escapeCsv)
      .join(",")
  );
  if (input.reportingConversion?.available) {
    const conversion = input.reportingConversion;
    lines.push(["summary", "revenus_consolides", conversion.reportingCurrency, String(conversion.collected)].map(escapeCsv).join(","));
    lines.push(["summary", "depenses_consolidees", conversion.reportingCurrency, String(conversion.expenses)].map(escapeCsv).join(","));
    lines.push(["summary", "performance_nette_consolidee", conversion.reportingCurrency, String(conversion.performanceNet)].map(escapeCsv).join(","));
    lines.push(["summary", "creances_ouverture_consolidees", conversion.reportingCurrency, String(conversion.receivableOpening)].map(escapeCsv).join(","));
    lines.push(["summary", "creances_cloture_consolidees", conversion.reportingCurrency, String(conversion.receivableClosing)].map(escapeCsv).join(","));
    lines.push(["summary", "cautions_ouverture_consolidees", conversion.reportingCurrency, String(conversion.depositsOpening)].map(escapeCsv).join(","));
    lines.push(["summary", "cautions_cloture_consolidees", conversion.reportingCurrency, String(conversion.depositsClosing)].map(escapeCsv).join(","));
  } else if (input.reportingConversion) {
    lines.push(["summary", "consolidation", input.reportingCurrency, "unavailable"].map(escapeCsv).join(","));
  }
  pushTotals(lines, "revenus_encaisses", input.statement.collected);
  pushTotals(lines, "depenses", input.statement.expenses);
  pushTotals(lines, "performance_nette", input.statement.performanceNet);
  pushTotals(lines, "creances_ouverture", input.statement.receivable.opening);
  pushTotals(lines, "creances_cloture", input.statement.receivable.closing);
  pushTotals(lines, "cautions_ouverture", input.statement.deposits.opening);
  pushTotals(lines, "cautions_recues", input.statement.deposits.periodCredits);
  pushTotals(lines, "cautions_remboursees", input.statement.deposits.periodDebits);
  pushTotals(lines, "cautions_cloture", input.statement.deposits.closing);

  for (const row of input.revenueLedger) {
    lines.push(
      [
        "revenu",
        row.tenantName,
        row.currencyCode,
        String(row.amount),
        row.paidDate,
        row.propertyName,
        row.originalAmount !== null && row.originalCurrencyCode
          ? `${row.originalAmount} ${row.originalCurrencyCode}`
          : "",
        row.appliedRate !== null ? String(row.appliedRate) : "",
        row.convertedAmount !== null ? String(row.convertedAmount) : "",
        row.rateSelectedAtIso ?? "",
        row.invoiceRemainingAmount !== null ? String(row.invoiceRemainingAmount) : "",
        row.invoiceCurrencyCode ?? "",
        row.fxMismatch ? "fx_mismatch" : row.note ?? ""
      ]
        .map(escapeCsv)
        .join(",")
    );
  }

  for (const row of input.expenseLedger) {
    lines.push(
      [
        "depense",
        row.title,
        row.currencyCode,
        String(row.amount),
        row.expenseDate,
        row.propertyName,
        "",
        "",
        "",
        "",
        "",
        "",
        row.note ?? ""
      ]
        .map(escapeCsv)
        .join(",")
    );
  }

  return lines.join("\n");
}
