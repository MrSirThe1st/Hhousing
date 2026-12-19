import { convert } from "../fx/convert";
import { moneyScaleForCurrency } from "../fx/round-money";
import { selectDefaultRate } from "../fx/select-default-rate";
import type { ExchangeRateQuotation } from "../fx/types";
import {
  normalizeCurrencyCode,
  type FinancialStatementTotals,
  type StatementCurrencyTotal
} from "./financial-statement";

export interface ReportingRateUse {
  fromCurrency: string;
  toCurrency: string;
  asOfDate: string;
  rateId: string;
  rate: string;
  effectiveDate: string;
}

export interface DatedCurrencyAmount {
  date: string;
  amount: number;
  currencyCode: string;
}

export interface ReportingCurrencyConversion {
  reportingCurrency: string;
  openingAsOfDate: string;
  closingAsOfDate: string;
  available: boolean;
  missingPairs: Array<{ fromCurrency: string; toCurrency: string; asOfDate: string }>;
  ratesUsed: ReportingRateUse[];
  collected: number | null;
  expenses: number | null;
  performanceNet: number | null;
  receivableOpening: number | null;
  receivableClosing: number | null;
  depositsOpening: number | null;
  depositsClosing: number | null;
}

export function previousIsoDate(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

function formatMoneyNumber(amount: number, currencyCode: string): string {
  return amount.toFixed(moneyScaleForCurrency(currencyCode));
}

export function convertSignedAmountToCurrency(input: {
  amount: number;
  fromCurrency: string;
  toCurrency: string;
  rates: readonly ExchangeRateQuotation[];
  asOfDate: string;
}): { amount: number; rate: ReportingRateUse | null } | null {
  const fromCurrency = normalizeCurrencyCode(input.fromCurrency);
  const toCurrency = normalizeCurrencyCode(input.toCurrency);
  if (fromCurrency === toCurrency) {
    return { amount: input.amount, rate: null };
  }
  if (input.amount === 0) {
    return { amount: 0, rate: null };
  }

  const quotation = selectDefaultRate(input.rates, fromCurrency, toCurrency, input.asOfDate);
  if (!quotation) {
    return null;
  }

  let converted;
  try {
    converted = convert({
      amount: formatMoneyNumber(Math.abs(input.amount), fromCurrency),
      amountCurrency: fromCurrency,
      targetCurrency: toCurrency,
      quotation
    });
  } catch {
    return null;
  }
  const signed = input.amount < 0 ? -Number(converted.converted.amount) : Number(converted.converted.amount);
  return {
    amount: signed,
    rate: {
      fromCurrency,
      toCurrency,
      asOfDate: input.asOfDate,
      rateId: quotation.id,
      rate: quotation.rate,
      effectiveDate: quotation.effectiveDate
    }
  };
}

export function consolidateCurrencyTotals(input: {
  totals: readonly StatementCurrencyTotal[];
  reportingCurrency: string;
  rates: readonly ExchangeRateQuotation[];
  asOfDate: string;
}): {
  amount: number | null;
  missingPairs: ReportingCurrencyConversion["missingPairs"];
  ratesUsed: ReportingRateUse[];
} {
  const reportingCurrency = normalizeCurrencyCode(input.reportingCurrency);
  let amount = 0;
  const missingPairs: ReportingCurrencyConversion["missingPairs"] = [];
  const ratesUsed: ReportingRateUse[] = [];

  for (const total of input.totals) {
    const converted = convertSignedAmountToCurrency({
      amount: total.amount,
      fromCurrency: total.currencyCode,
      toCurrency: reportingCurrency,
      rates: input.rates,
      asOfDate: input.asOfDate
    });
    if (!converted) {
      missingPairs.push({
        fromCurrency: normalizeCurrencyCode(total.currencyCode),
        toCurrency: reportingCurrency,
        asOfDate: input.asOfDate
      });
      continue;
    }
    amount += converted.amount;
    if (converted.rate) {
      ratesUsed.push(converted.rate);
    }
  }

  if (missingPairs.length > 0) {
    return { amount: null, missingPairs, ratesUsed };
  }

  return { amount, missingPairs, ratesUsed };
}

export function consolidateDatedAmounts(input: {
  rows: readonly DatedCurrencyAmount[];
  reportingCurrency: string;
  rates: readonly ExchangeRateQuotation[];
}): {
  amount: number | null;
  missingPairs: ReportingCurrencyConversion["missingPairs"];
  ratesUsed: ReportingRateUse[];
} {
  const reportingCurrency = normalizeCurrencyCode(input.reportingCurrency);
  let amount = 0;
  const missingPairs: ReportingCurrencyConversion["missingPairs"] = [];
  const ratesUsed: ReportingRateUse[] = [];

  for (const row of input.rows) {
    const converted = convertSignedAmountToCurrency({
      amount: row.amount,
      fromCurrency: row.currencyCode,
      toCurrency: reportingCurrency,
      rates: input.rates,
      asOfDate: row.date
    });
    if (!converted) {
      missingPairs.push({
        fromCurrency: normalizeCurrencyCode(row.currencyCode),
        toCurrency: reportingCurrency,
        asOfDate: row.date
      });
      continue;
    }
    amount += converted.amount;
    if (converted.rate) {
      ratesUsed.push(converted.rate);
    }
  }

  if (missingPairs.length > 0) {
    return { amount: null, missingPairs, ratesUsed };
  }

  return { amount, missingPairs, ratesUsed };
}

export function consolidateFinancialStatement(input: {
  statement: FinancialStatementTotals;
  reportingCurrency: string;
  openingRates: readonly ExchangeRateQuotation[];
  closingRates: readonly ExchangeRateQuotation[];
  from: string;
  to: string;
  collectedRows?: readonly DatedCurrencyAmount[];
  expenseRows?: readonly DatedCurrencyAmount[];
}): ReportingCurrencyConversion {
  const reportingCurrency = normalizeCurrencyCode(input.reportingCurrency);
  const openingAsOfDate = previousIsoDate(input.from);
  const closingAsOfDate = input.to;

  const collected = input.collectedRows
    ? consolidateDatedAmounts({
        rows: input.collectedRows,
        reportingCurrency,
        rates: input.closingRates
      })
    : consolidateCurrencyTotals({
        totals: input.statement.collected,
        reportingCurrency,
        rates: input.closingRates,
        asOfDate: closingAsOfDate
      });
  const expenses = input.expenseRows
    ? consolidateDatedAmounts({
        rows: input.expenseRows,
        reportingCurrency,
        rates: input.closingRates
      })
    : consolidateCurrencyTotals({
        totals: input.statement.expenses,
        reportingCurrency,
        rates: input.closingRates,
        asOfDate: closingAsOfDate
      });
  const receivableOpening = consolidateCurrencyTotals({
    totals: input.statement.receivable.opening,
    reportingCurrency,
    rates: input.openingRates,
    asOfDate: openingAsOfDate
  });
  const receivableClosing = consolidateCurrencyTotals({
    totals: input.statement.receivable.closing,
    reportingCurrency,
    rates: input.closingRates,
    asOfDate: closingAsOfDate
  });
  const depositsOpening = consolidateCurrencyTotals({
    totals: input.statement.deposits.opening,
    reportingCurrency,
    rates: input.openingRates,
    asOfDate: openingAsOfDate
  });
  const depositsClosing = consolidateCurrencyTotals({
    totals: input.statement.deposits.closing,
    reportingCurrency,
    rates: input.closingRates,
    asOfDate: closingAsOfDate
  });

  const missingPairs = [
    ...collected.missingPairs,
    ...expenses.missingPairs,
    ...receivableOpening.missingPairs,
    ...receivableClosing.missingPairs,
    ...depositsOpening.missingPairs,
    ...depositsClosing.missingPairs
  ];
  const ratesUsed = [
    ...collected.ratesUsed,
    ...expenses.ratesUsed,
    ...receivableOpening.ratesUsed,
    ...receivableClosing.ratesUsed,
    ...depositsOpening.ratesUsed,
    ...depositsClosing.ratesUsed
  ];
  const available = missingPairs.length === 0;
  const performanceNet =
    available && collected.amount !== null && expenses.amount !== null
      ? collected.amount - expenses.amount
      : null;

  return {
    reportingCurrency,
    openingAsOfDate,
    closingAsOfDate,
    available,
    missingPairs,
    ratesUsed,
    collected: available ? collected.amount : null,
    expenses: available ? expenses.amount : null,
    performanceNet,
    receivableOpening: available ? receivableOpening.amount : null,
    receivableClosing: available ? receivableClosing.amount : null,
    depositsOpening: available ? depositsOpening.amount : null,
    depositsClosing: available ? depositsClosing.amount : null
  };
}
