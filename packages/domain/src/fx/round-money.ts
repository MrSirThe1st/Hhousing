import {
  DecimalError,
  formatScaled,
  parseToScaled,
  roundHalfUpScaled
} from "./decimal";

/** Default money precision for USD/CDF (and most fiat). */
export const DEFAULT_MONEY_SCALE = 2;

/** Rate book stores up to 6 decimal places. */
export const RATE_SCALE = 6;

/** Intermediate multiply/divide headroom before money rounding. */
export const FX_WORK_SCALE = 8;

const CURRENCY_SCALE: Record<string, number> = {
  USD: 2,
  CDF: 2,
  EUR: 2,
  XAF: 0,
  XOF: 0
};

export function moneyScaleForCurrency(currencyCode: string): number {
  const code = currencyCode.trim().toUpperCase();
  if (CURRENCY_SCALE[code] !== undefined) {
    return CURRENCY_SCALE[code];
  }
  return DEFAULT_MONEY_SCALE;
}

/**
 * Round a decimal string half-up to the currency's money precision.
 */
export function roundMoney(amount: string, currencyCode: string): string {
  const scale = moneyScaleForCurrency(currencyCode);
  const work = parseToScaled(amount, FX_WORK_SCALE);
  const rounded = roundHalfUpScaled(work, FX_WORK_SCALE, scale);
  return formatScaled(rounded, scale);
}

/**
 * Normalize a rate string to RATE_SCALE (pad/truncate with half-up from work scale).
 */
export function normalizeRate(rate: string): string {
  const parsed = parseToScaled(rate, RATE_SCALE + 2);
  if (parsed <= 0n) {
    throw new DecimalError("rate must be positive");
  }
  const rounded = roundHalfUpScaled(parsed, RATE_SCALE + 2, RATE_SCALE);
  return formatScaled(rounded, RATE_SCALE);
}
