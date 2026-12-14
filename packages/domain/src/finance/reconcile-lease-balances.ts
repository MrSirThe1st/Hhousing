import type { ReconciliationResult } from "./ledger.types";

/** Absolute amount difference allowed before declaring a mismatch. */
export const RECONCILIATION_EPSILON = 0.01;

function reconcileAmounts(
  operationalAmount: number,
  ledgerAmount: number,
  epsilon: number = RECONCILIATION_EPSILON
): ReconciliationResult {
  const difference = Math.round((operationalAmount - ledgerAmount + Number.EPSILON) * 100) / 100;
  return {
    match: Math.abs(difference) <= epsilon,
    operationalAmount,
    ledgerAmount,
    difference,
    epsilon
  };
}

/** Compare lease operational receivable projection to ledger-derived receivable balance. */
export function reconcileLeaseOperationalBalance(
  operationalAmount: number,
  ledgerAmount: number
): ReconciliationResult {
  return reconcileAmounts(operationalAmount, ledgerAmount);
}

/** Compare deposit liability projection to ledger-derived deposit liability balance. */
export function reconcileDepositLiability(
  operationalAmount: number,
  ledgerAmount: number
): ReconciliationResult {
  return reconcileAmounts(operationalAmount, ledgerAmount);
}
