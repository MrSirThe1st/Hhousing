import {
  addCurrencyTotals,
  consolidateFinancialStatement,
  currencyTotalsEqual,
  previousIsoDate,
  type DatedCurrencyAmount,
  type ReportingCurrencyConversion,
  type StatementCurrencyTotal
} from "@hhousing/domain";
import type { ExchangeRateRepository } from "./exchange-rate-record.types";
import type { FinanceLedgerRepository, LedgerReportFilters } from "./finance-ledger-record.types";
import type { LoadedFinancialStatement } from "./load-financial-statement";

const CONVERSION_PAGE_LIMIT = 50;
const CONVERSION_MAX_PAGES = 20;

function unavailableConversion(
  reportingCurrency: string,
  from: string,
  to: string,
  missingPairs: ReportingCurrencyConversion["missingPairs"] = []
): ReportingCurrencyConversion {
  return {
    reportingCurrency,
    openingAsOfDate: previousIsoDate(from),
    closingAsOfDate: to,
    available: false,
    missingPairs,
    ratesUsed: [],
    collected: null,
    expenses: null,
    performanceNet: null,
    receivableOpening: null,
    receivableClosing: null,
    depositsOpening: null,
    depositsClosing: null
  };
}

export async function listReportingPairRates(
  rates: ExchangeRateRepository,
  organizationId: string,
  reportingCurrency: string,
  asOfDate: string
) {
  const [usdRates, cdfRates] = await Promise.all([
    rates.listApplicable({
      organizationId,
      fromCurrency: "USD",
      toCurrency: reportingCurrency,
      asOfDate
    }),
    rates.listApplicable({
      organizationId,
      fromCurrency: "CDF",
      toCurrency: reportingCurrency,
      asOfDate
    })
  ]);
  const byId = new Map([...usdRates, ...cdfRates].map((rate) => [rate.id, rate]));
  return [...byId.values()];
}

async function loadAllRevenueRows(
  ledger: FinanceLedgerRepository,
  filters: LedgerReportFilters
): Promise<DatedCurrencyAmount[] | null> {
  const rows: DatedCurrencyAmount[] = [];
  let cursor: string | null = null;
  for (let pageIndex = 0; pageIndex < CONVERSION_MAX_PAGES; pageIndex += 1) {
    const page = await ledger.listRevenueLedgerPage({
      ...filters,
      limit: CONVERSION_PAGE_LIMIT,
      cursor
    });
    rows.push(
      ...page.rows.map((row) => ({
        date: row.paidDate,
        amount: row.amount,
        currencyCode: row.currencyCode
      }))
    );
    cursor = page.nextCursor;
    if (!cursor) {
      return rows;
    }
  }
  return null;
}

async function loadAllExpenseRows(
  ledger: FinanceLedgerRepository,
  filters: LedgerReportFilters
): Promise<DatedCurrencyAmount[] | null> {
  const rows: DatedCurrencyAmount[] = [];
  let cursor: string | null = null;
  for (let pageIndex = 0; pageIndex < CONVERSION_MAX_PAGES; pageIndex += 1) {
    const page = await ledger.listExpenseLedgerPage({
      ...filters,
      limit: CONVERSION_PAGE_LIMIT,
      cursor
    });
    rows.push(
      ...page.rows.map((row) => ({
        date: row.expenseDate,
        amount: row.amount,
        currencyCode: row.currencyCode
      }))
    );
    cursor = page.nextCursor;
    if (!cursor) {
      return rows;
    }
  }
  return null;
}

function sumRowsByCurrency(rows: readonly DatedCurrencyAmount[]): StatementCurrencyTotal[] {
  return rows.reduce(
    (totals, row) => addCurrencyTotals(totals, [{ currencyCode: row.currencyCode, amount: row.amount }]),
    [] as StatementCurrencyTotal[]
  );
}

export async function consolidateStatementReportingCurrency(
  statement: LoadedFinancialStatement,
  reportingCurrency: string,
  rates: ExchangeRateRepository,
  ledger: FinanceLedgerRepository
): Promise<ReportingCurrencyConversion> {
  const organizationId = statement.filters.organizationId;
  if (!organizationId) {
    return consolidateFinancialStatement({
      statement,
      reportingCurrency,
      openingRates: [],
      closingRates: [],
      from: statement.filters.from,
      to: statement.filters.to,
      collectedRows: [],
      expenseRows: []
    });
  }

  const openingAsOfDate = previousIsoDate(statement.filters.from);
  const [openingRates, closingRates, collectedRows, expenseRows] = await Promise.all([
    listReportingPairRates(rates, organizationId, reportingCurrency, openingAsOfDate),
    listReportingPairRates(rates, organizationId, reportingCurrency, statement.filters.to),
    loadAllRevenueRows(ledger, statement.filters),
    loadAllExpenseRows(ledger, statement.filters)
  ]);

  if (!collectedRows || !expenseRows) {
    return unavailableConversion(reportingCurrency, statement.filters.from, statement.filters.to);
  }

  if (
    !currencyTotalsEqual(sumRowsByCurrency(collectedRows), statement.collected) ||
    !currencyTotalsEqual(sumRowsByCurrency(expenseRows), statement.expenses)
  ) {
    return unavailableConversion(reportingCurrency, statement.filters.from, statement.filters.to);
  }

  return consolidateFinancialStatement({
    statement,
    reportingCurrency,
    openingRates,
    closingRates,
    from: statement.filters.from,
    to: statement.filters.to,
    collectedRows,
    expenseRows
  });
}
