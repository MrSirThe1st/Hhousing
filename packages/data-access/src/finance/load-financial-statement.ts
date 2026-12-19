import {
  assembleFinancialStatementTotals,
  depositIdentityHolds,
  receivableIdentityHolds,
  type FinancialStatementTotals
} from "@hhousing/domain";
import type {
  FinanceLedgerRepository,
  LedgerReportFilters,
  SumCollectedRevenueResult,
  SumOperatingExpensesResult
} from "./finance-ledger-record.types";

export interface LoadedFinancialStatement extends FinancialStatementTotals {
  filters: LedgerReportFilters;
  collectedSummary: SumCollectedRevenueResult;
  expenseSummary: SumOperatingExpensesResult;
  receivableIdentityOk: boolean;
  depositIdentityOk: boolean;
}

export async function loadFinancialStatement(
  ledger: FinanceLedgerRepository,
  filters: LedgerReportFilters
): Promise<LoadedFinancialStatement> {
  const asOfScope = {
    organizationId: filters.organizationId,
    propertyId: filters.propertyId,
    propertyIds: filters.propertyIds,
    leaseIds: filters.leaseIds
  };

  const [
    collectedSummary,
    expenseSummary,
    openingReceivable,
    closingReceivable,
    receivableMovements,
    openingDeposits,
    closingDeposits,
    depositMovements
  ] = await Promise.all([
    ledger.sumCollectedRevenue(filters),
    ledger.sumOperatingExpenses(filters),
    ledger.sumReceivableBalancesAsOf({
      ...asOfScope,
      asOf: filters.from,
      comparison: "lt"
    }),
    ledger.sumReceivableBalancesAsOf({
      ...asOfScope,
      asOf: filters.to,
      comparison: "lte"
    }),
    ledger.sumReceivablePeriodMovements(filters),
    ledger.sumDepositLiabilityBalancesAsOf({
      ...asOfScope,
      asOf: filters.from,
      comparison: "lt"
    }),
    ledger.sumDepositLiabilityBalancesAsOf({
      ...asOfScope,
      asOf: filters.to,
      comparison: "lte"
    }),
    ledger.sumDepositLiabilityPeriodMovements(filters)
  ]);

  const totals = assembleFinancialStatementTotals({
    collected: collectedSummary.revenueTotals,
    expenses: expenseSummary.totals,
    receivable: {
      opening: openingReceivable,
      periodDebits: receivableMovements.debits,
      periodCredits: receivableMovements.credits,
      closing: closingReceivable
    },
    deposits: {
      opening: openingDeposits,
      periodCredits: depositMovements.credits,
      periodDebits: depositMovements.debits,
      closing: closingDeposits
    }
  });

  return {
    ...totals,
    filters,
    collectedSummary,
    expenseSummary,
    receivableIdentityOk: receivableIdentityHolds(totals.receivable),
    depositIdentityOk: depositIdentityHolds(totals.deposits)
  };
}
