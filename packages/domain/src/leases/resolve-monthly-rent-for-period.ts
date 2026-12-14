/**
 * NHO-34: resolve rent for a billing period from effective-dated terms.
 * Picks the latest term with effective_date <= period start (YYYY-MM-01).
 * Falls back to the lease's current monthly rent when no term applies.
 */
export interface ResolveMonthlyRentTermInput {
  effectiveDate: string;
  monthlyRentAmount: number;
}

export interface ResolveMonthlyRentForPeriodInput {
  /** Billing period YYYY-MM. */
  period: string;
  fallbackMonthlyRent: number;
  terms: readonly ResolveMonthlyRentTermInput[];
}

function parsePeriod(period: string): { year: number; month: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(period);
  if (!match) {
    throw new Error("INVALID_PERIOD");
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error("INVALID_PERIOD");
  }
  return { year, month };
}

/** First calendar day of a YYYY-MM period (UTC date string). */
export function periodStartDate(period: string): string {
  const { year, month } = parsePeriod(period);
  return `${year}-${String(month).padStart(2, "0")}-01`;
}

export function resolveMonthlyRentForPeriod(
  input: ResolveMonthlyRentForPeriodInput
): number {
  if (!Number.isFinite(input.fallbackMonthlyRent) || input.fallbackMonthlyRent < 0) {
    throw new Error("INVALID_MONTHLY_RENT");
  }

  const periodStart = periodStartDate(input.period);
  let best: ResolveMonthlyRentTermInput | null = null;

  for (const term of input.terms) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(term.effectiveDate)) {
      continue;
    }
    if (term.effectiveDate > periodStart) {
      continue;
    }
    if (!Number.isFinite(term.monthlyRentAmount) || term.monthlyRentAmount <= 0) {
      continue;
    }
    if (!best || term.effectiveDate > best.effectiveDate) {
      best = term;
    }
  }

  return best ? best.monthlyRentAmount : input.fallbackMonthlyRent;
}
