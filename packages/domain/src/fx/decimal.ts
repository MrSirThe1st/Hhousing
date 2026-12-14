/**
 * Pure fixed-scale decimal helpers for FX/money (no JS float arithmetic).
 * Values are decimal strings; internal math uses BigInt scaled integers.
 */

const DIGITS = /^[+-]?\d+(\.\d+)?$/;

export class DecimalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DecimalError";
  }
}

function assertDecimalString(value: string, label: string): void {
  const trimmed = value.trim();
  if (!DIGITS.test(trimmed)) {
    throw new DecimalError(`${label} must be a decimal string`);
  }
}

/** Parse decimal string into scaled BigInt (value * 10^scale). */
export function parseToScaled(value: string, scale: number): bigint {
  assertDecimalString(value, "value");
  if (!Number.isInteger(scale) || scale < 0) {
    throw new DecimalError("scale must be a non-negative integer");
  }

  const trimmed = value.trim();
  const negative = trimmed.startsWith("-");
  const unsigned = trimmed.replace(/^[+-]/, "");
  const [wholePart, fracPart = ""] = unsigned.split(".");

  if (fracPart.length > scale) {
    // Truncate excess for intermediate ops; callers round explicitly for money.
    const kept = fracPart.slice(0, scale);
    const scaled = BigInt(wholePart + kept.padEnd(scale, "0"));
    return negative ? -scaled : scaled;
  }

  const scaled = BigInt(wholePart + fracPart.padEnd(scale, "0"));
  return negative ? -scaled : scaled;
}

/** Format scaled BigInt as decimal string with exact `scale` fraction digits. */
export function formatScaled(scaled: bigint, scale: number): string {
  if (!Number.isInteger(scale) || scale < 0) {
    throw new DecimalError("scale must be a non-negative integer");
  }

  const negative = scaled < 0n;
  const abs = negative ? -scaled : scaled;
  const raw = abs.toString().padStart(scale + 1, "0");

  if (scale === 0) {
    return `${negative ? "-" : ""}${raw}`;
  }

  const whole = raw.slice(0, -scale) || "0";
  const frac = raw.slice(-scale);
  return `${negative ? "-" : ""}${whole}.${frac}`;
}

/**
 * Round half-up (away from zero on .5) from `fromScale` down to `toScale`.
 * Example: 1.235 at scale 3 → 1.24 at scale 2.
 */
export function roundHalfUpScaled(
  scaled: bigint,
  fromScale: number,
  toScale: number
): bigint {
  if (toScale > fromScale) {
    throw new DecimalError("toScale must be <= fromScale");
  }
  if (toScale === fromScale) {
    return scaled;
  }

  const factor = 10n ** BigInt(fromScale - toScale);
  const negative = scaled < 0n;
  const abs = negative ? -scaled : scaled;
  const quotient = abs / factor;
  const remainder = abs % factor;
  const half = factor / 2n;
  const rounded = remainder >= half ? quotient + 1n : quotient;
  return negative ? -rounded : rounded;
}

export function multiplyScaled(
  left: bigint,
  leftScale: number,
  right: bigint,
  rightScale: number
): { scaled: bigint; scale: number } {
  return {
    scaled: left * right,
    scale: leftScale + rightScale
  };
}

/**
 * Divide left/right with result scaled to `resultScale` using round half-up.
 */
export function divideScaled(
  left: bigint,
  leftScale: number,
  right: bigint,
  rightScale: number,
  resultScale: number
): bigint {
  if (right === 0n) {
    throw new DecimalError("division by zero");
  }

  // left/right in true value = (left / 10^leftScale) / (right / 10^rightScale)
  // = left * 10^rightScale / (right * 10^leftScale)
  // Want result * 10^resultScale ≈ that value →
  // numerator = left * 10^(rightScale + resultScale)
  // denominator = right * 10^leftScale
  const numerator = left * 10n ** BigInt(rightScale + resultScale);
  const denominator = right * 10n ** BigInt(leftScale);

  const negative = numerator < 0n !== denominator < 0n;
  const absNum = numerator < 0n ? -numerator : numerator;
  const absDen = denominator < 0n ? -denominator : denominator;

  const quotient = absNum / absDen;
  const remainder = absNum % absDen;
  // half-up: remainder*2 >= den → round up
  const rounded = remainder * 2n >= absDen ? quotient + 1n : quotient;
  return negative ? -rounded : rounded;
}

/** Compare two decimal strings after normalizing to the same scale. */
export function compareDecimalStrings(a: string, b: string, scale: number): number {
  const left = parseToScaled(a, scale);
  const right = parseToScaled(b, scale);
  if (left === right) return 0;
  return left < right ? -1 : 1;
}
