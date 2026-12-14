import { compareDecimalStrings, formatScaled, parseToScaled } from "./decimal";
import { moneyScaleForCurrency } from "./round-money";
import type { FxGainLossDecision } from "./types";

/**
 * v1 FX gain/loss policy (Marc-approved):
 *
 * Ordinary CDF→USD (or any) conversion at the selected/default rate is NOT
 * automatic fx_gain / fx_loss. Categories in migration 0076 are reserved.
 *
 * Gain/loss WOULD post only when converted settlement disagrees with an
 * already-stored carrying conversion (same payment / receivable already
 * valued in invoice currency at a prior rate, and a later settlement uses a
 * different converted amount).
 *
 * Until a carrying conversion exists on the payment/receivable path, v1
 * skips gain/loss posts entirely.
 */
export function decideFxGainLoss(input: {
  /** Invoice-currency amount already carried (null = no carrying conversion). */
  carryingConvertedAmount: string | null;
  /** Invoice-currency amount from current settlement conversion. */
  settlementConvertedAmount: string;
  invoiceCurrency: string;
}): FxGainLossDecision {
  if (input.carryingConvertedAmount === null) {
    return {
      shouldPost: false,
      trigger: "none",
      differenceInInvoiceCurrency: null,
      rationale:
        "Ordinary conversion at selected rate — no carrying conversion; fx_gain/fx_loss reserved (v1 skip)."
    };
  }

  const scale = moneyScaleForCurrency(input.invoiceCurrency);
  const cmp = compareDecimalStrings(
    input.settlementConvertedAmount,
    input.carryingConvertedAmount,
    scale
  );

  if (cmp === 0) {
    return {
      shouldPost: false,
      trigger: "none",
      differenceInInvoiceCurrency: null,
      rationale: "Settlement matches carrying conversion; no FX difference."
    };
  }

  const difference = formatScaled(
    parseToScaled(input.settlementConvertedAmount, scale) -
      parseToScaled(input.carryingConvertedAmount, scale),
    scale
  );

  return {
    shouldPost: true,
    trigger: "settlement_disagrees_with_carrying_conversion",
    differenceInInvoiceCurrency: difference,
    rationale:
      "Settlement converted amount disagrees with stored carrying conversion — WOULD post fx_gain (credit) or fx_loss (debit) on tenant_receivable."
  };
}

/** v1 allocate path: always skip gain/loss posts (no carrying conversion yet). */
export function shouldPostFxGainLossInV1Allocate(): false {
  return false;
}
