import {
  DecimalError,
  divideScaled,
  formatScaled,
  parseToScaled,
  roundHalfUpScaled
} from "./decimal";
import {
  moneyScaleForCurrency,
  normalizeRate,
  RATE_SCALE
} from "./round-money";
import type { FxConvertInput, FxConvertResult, FxConvertMode } from "./types";

function normalizeCurrency(code: string): string {
  return code.trim().toUpperCase();
}

/**
 * Resolve multiply vs divide from the rate-book quotation without inverting the stored rate.
 *
 * Quotation: 1 base = rate quote.
 * - amount in base → target quote: multiply by rate
 * - amount in quote → target base: divide by rate
 *
 * Rejects pairs that do not match the quotation currencies (no silent 1/rate swap).
 */
export function resolveConvertMode(
  amountCurrency: string,
  targetCurrency: string,
  baseCurrency: string,
  quoteCurrency: string
): FxConvertMode {
  const from = normalizeCurrency(amountCurrency);
  const to = normalizeCurrency(targetCurrency);
  const base = normalizeCurrency(baseCurrency);
  const quote = normalizeCurrency(quoteCurrency);

  if (from === to) {
    throw new DecimalError("amountCurrency and targetCurrency must differ");
  }
  if (base === quote) {
    throw new DecimalError("baseCurrency and quoteCurrency must differ");
  }

  if (from === base && to === quote) {
    return "multiply";
  }
  if (from === quote && to === base) {
    return "divide";
  }

  throw new DecimalError(
    `Rate quotation ${base}/${quote} cannot convert ${from}→${to} without inverting the stored rate`
  );
}

/**
 * Convert amount using an append-only rate-book quotation.
 * Uses scaled integer math; money result is half-up to currency precision.
 */
export function convert(input: FxConvertInput): FxConvertResult {
  const amountCurrency = normalizeCurrency(input.amountCurrency);
  const targetCurrency = normalizeCurrency(input.targetCurrency);
  const baseCurrency = normalizeCurrency(input.quotation.baseCurrency);
  const quoteCurrency = normalizeCurrency(input.quotation.quoteCurrency);
  const appliedRate = normalizeRate(input.quotation.rate);
  const moneyScale =
    input.moneyScale ?? moneyScaleForCurrency(targetCurrency);

  const mode = resolveConvertMode(
    amountCurrency,
    targetCurrency,
    baseCurrency,
    quoteCurrency
  );

  const amountScaled = parseToScaled(input.amount, moneyScale);
  if (amountScaled <= 0n) {
    throw new DecimalError("amount must be positive");
  }

  const rateScaled = parseToScaled(appliedRate, RATE_SCALE);
  let convertedScaled: bigint;

  if (mode === "multiply") {
    // (amount * rate) with product scale moneyScale+RATE_SCALE, then half-up to moneyScale
    const product = amountScaled * rateScaled;
    const productScale = moneyScale + RATE_SCALE;
    convertedScaled = roundHalfUpScaled(product, productScale, moneyScale);
  } else {
    convertedScaled = divideScaled(
      amountScaled,
      moneyScale,
      rateScaled,
      RATE_SCALE,
      moneyScale
    );
  }

  if (convertedScaled <= 0n) {
    throw new DecimalError("converted amount must be positive");
  }

  return {
    original: {
      amount: formatScaled(amountScaled, moneyScale),
      currencyCode: amountCurrency
    },
    converted: {
      amount: formatScaled(convertedScaled, moneyScale),
      currencyCode: targetCurrency
    },
    appliedRate,
    mode
  };
}
