import type { ExchangeRateQuotation } from "./types";

function normalizeCurrency(code: string): string {
  return code.trim().toUpperCase();
}

/** True when the quotation can convert between the two currencies (either orientation). */
export function rateCoversPair(
  rate: Pick<ExchangeRateQuotation, "baseCurrency" | "quoteCurrency">,
  currencyA: string,
  currencyB: string
): boolean {
  const a = normalizeCurrency(currencyA);
  const b = normalizeCurrency(currencyB);
  const base = normalizeCurrency(rate.baseCurrency);
  const quote = normalizeCurrency(rate.quoteCurrency);
  return (
    (base === a && quote === b) ||
    (base === b && quote === a)
  );
}

/**
 * Default rate: latest effective_date <= asOfDate (paid_date), then latest created_at.
 * Only considers rates that cover fromCurrency↔toCurrency.
 */
export function selectDefaultRate(
  rates: readonly ExchangeRateQuotation[],
  fromCurrency: string,
  toCurrency: string,
  asOfDate: string
): ExchangeRateQuotation | null {
  const applicable = rates.filter(
    (rate) =>
      rate.effectiveDate <= asOfDate &&
      rateCoversPair(rate, fromCurrency, toCurrency)
  );

  if (applicable.length === 0) {
    return null;
  }

  applicable.sort((left, right) => {
    if (left.effectiveDate !== right.effectiveDate) {
      return left.effectiveDate < right.effectiveDate ? 1 : -1;
    }
    if (left.createdAtIso !== right.createdAtIso) {
      return left.createdAtIso < right.createdAtIso ? 1 : -1;
    }
    return left.id < right.id ? 1 : -1;
  });

  return applicable[0] ?? null;
}

/**
 * Whether an operator-selected rate is applicable for the settlement.
 * Requires covering pair and effective_date <= paidDate.
 */
export function isRateApplicable(
  rate: ExchangeRateQuotation,
  fromCurrency: string,
  toCurrency: string,
  paidDate: string
): boolean {
  return (
    rate.effectiveDate <= paidDate &&
    rateCoversPair(rate, fromCurrency, toCurrency)
  );
}
