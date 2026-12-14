import type { Payment, ReconciliationResult } from "@hhousing/domain";
import {
  reconcileDepositLiability,
  reconcileLeaseOperationalBalance
} from "@hhousing/domain";
import type { FinanceLedgerRepository } from "@hhousing/data-access";

/**
 * Dual-run reconcile path until ledger cutover (NHO-24).
 * Manager finance-reporting already splits deposits from revenue; this helper
 * compares payments-derived AR / deposit liability to ledger balances.
 */

export interface OperationalLeaseBalances {
  /** Sum of unpaid non-deposit charges (pending + overdue). */
  receivable: number;
  /** Paid deposits minus optional refunded amount (liability remaining). */
  depositLiability: number;
  currencyCode: string;
}

export interface LeaseDualRunReconcileResult {
  organizationId: string;
  leaseId: string;
  currencyCode: string;
  operational: OperationalLeaseBalances;
  receivable: ReconciliationResult;
  depositLiability: ReconciliationResult;
  match: boolean;
}

export function deriveOperationalBalancesFromPayments(
  payments: readonly Payment[],
  options?: {
    currencyCode?: string;
    /** Deposit refund already paid/settled (reduces liability). */
    depositRefundAmount?: number;
  }
): OperationalLeaseBalances {
  const currencyCode =
    options?.currencyCode ??
    payments[0]?.currencyCode ??
    "USD";

  let receivable = 0;
  let depositLiability = 0;

  for (const payment of payments) {
    if (payment.currencyCode !== currencyCode) {
      continue;
    }

    if (payment.paymentKind === "deposit") {
      if (payment.status === "paid") {
        depositLiability += payment.amount;
      }
      continue;
    }

    if (payment.status === "pending" || payment.status === "overdue") {
      receivable += payment.amount;
    }
  }

  const refund = options?.depositRefundAmount ?? 0;
  depositLiability = Math.max(0, depositLiability - refund);

  return {
    receivable: roundMoney(receivable),
    depositLiability: roundMoney(depositLiability),
    currencyCode
  };
}

function roundMoney(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

export async function reconcileLeaseDualRun(input: {
  organizationId: string;
  leaseId: string;
  payments: readonly Payment[];
  ledger: FinanceLedgerRepository;
  currencyCode?: string;
  depositRefundAmount?: number;
}): Promise<LeaseDualRunReconcileResult> {
  const operational = deriveOperationalBalancesFromPayments(input.payments, {
    currencyCode: input.currencyCode,
    depositRefundAmount: input.depositRefundAmount
  });

  const ledgerReceivable = await input.ledger.sumLeaseReceivableBalance(
    input.organizationId,
    input.leaseId,
    operational.currencyCode
  );
  const ledgerDeposit = await input.ledger.sumDepositLiabilityBalance(
    input.organizationId,
    input.leaseId,
    operational.currencyCode
  );

  const receivable = reconcileLeaseOperationalBalance(
    operational.receivable,
    ledgerReceivable?.receivableBalance ?? 0
  );
  const depositLiability = reconcileDepositLiability(
    operational.depositLiability,
    ledgerDeposit?.liabilityBalance ?? 0
  );

  return {
    organizationId: input.organizationId,
    leaseId: input.leaseId,
    currencyCode: operational.currencyCode,
    operational,
    receivable,
    depositLiability,
    match: receivable.match && depositLiability.match
  };
}
