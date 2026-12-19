export interface StatementCurrencyTotal {
  currencyCode: string;
  amount: number;
}

export interface ReceivableRollforward {
  opening: StatementCurrencyTotal[];
  periodDebits: StatementCurrencyTotal[];
  periodCredits: StatementCurrencyTotal[];
  closing: StatementCurrencyTotal[];
}

export interface DepositLiabilityRollforward {
  opening: StatementCurrencyTotal[];
  periodCredits: StatementCurrencyTotal[];
  periodDebits: StatementCurrencyTotal[];
  closing: StatementCurrencyTotal[];
}

export interface FinancialStatementTotals {
  collected: StatementCurrencyTotal[];
  expenses: StatementCurrencyTotal[];
  performanceNet: StatementCurrencyTotal[];
  receivable: ReceivableRollforward;
  deposits: DepositLiabilityRollforward;
}

const EPSILON = 0.001;

export function normalizeCurrencyCode(currencyCode: string): string {
  return currencyCode.trim().toUpperCase();
}

export function sortCurrencyTotals(
  totals: readonly StatementCurrencyTotal[]
): StatementCurrencyTotal[] {
  return [...totals]
    .map((item) => ({
      currencyCode: normalizeCurrencyCode(item.currencyCode),
      amount: item.amount
    }))
    .filter((item) => item.currencyCode.length > 0)
    .sort((left, right) => left.currencyCode.localeCompare(right.currencyCode, "fr"));
}

export function addCurrencyTotals(
  left: readonly StatementCurrencyTotal[],
  right: readonly StatementCurrencyTotal[]
): StatementCurrencyTotal[] {
  const summary = new Map<string, number>();
  for (const item of [...left, ...right]) {
    const code = normalizeCurrencyCode(item.currencyCode);
    summary.set(code, (summary.get(code) ?? 0) + item.amount);
  }
  return sortCurrencyTotals(
    [...summary.entries()].map(([currencyCode, amount]) => ({ currencyCode, amount }))
  );
}

export function subtractCurrencyTotals(
  minuend: readonly StatementCurrencyTotal[],
  subtrahend: readonly StatementCurrencyTotal[]
): StatementCurrencyTotal[] {
  const result = new Map<string, number>();
  for (const item of minuend) {
    result.set(normalizeCurrencyCode(item.currencyCode), item.amount);
  }
  for (const item of subtrahend) {
    const code = normalizeCurrencyCode(item.currencyCode);
    result.set(code, (result.get(code) ?? 0) - item.amount);
  }
  return sortCurrencyTotals(
    [...result.entries()]
      .map(([currencyCode, amount]) => ({ currencyCode, amount }))
      .filter((item) => item.amount !== 0)
  );
}

export function performanceNet(
  collected: readonly StatementCurrencyTotal[],
  expenses: readonly StatementCurrencyTotal[]
): StatementCurrencyTotal[] {
  return subtractCurrencyTotals(collected, expenses);
}

export function rollforwardClosing(
  opening: readonly StatementCurrencyTotal[],
  increases: readonly StatementCurrencyTotal[],
  decreases: readonly StatementCurrencyTotal[]
): StatementCurrencyTotal[] {
  return subtractCurrencyTotals(addCurrencyTotals(opening, increases), decreases);
}

export function currencyTotalsEqual(
  left: readonly StatementCurrencyTotal[],
  right: readonly StatementCurrencyTotal[]
): boolean {
  const leftMap = new Map(
    sortCurrencyTotals(left).map((item) => [item.currencyCode, item.amount])
  );
  const rightMap = new Map(
    sortCurrencyTotals(right).map((item) => [item.currencyCode, item.amount])
  );
  const codes = new Set([...leftMap.keys(), ...rightMap.keys()]);
  for (const code of codes) {
    if (Math.abs((leftMap.get(code) ?? 0) - (rightMap.get(code) ?? 0)) > EPSILON) {
      return false;
    }
  }
  return true;
}

export function receivableIdentityHolds(rollforward: ReceivableRollforward): boolean {
  return currencyTotalsEqual(
    rollforward.closing,
    rollforwardClosing(rollforward.opening, rollforward.periodDebits, rollforward.periodCredits)
  );
}

export function depositIdentityHolds(rollforward: DepositLiabilityRollforward): boolean {
  return currencyTotalsEqual(
    rollforward.closing,
    rollforwardClosing(rollforward.opening, rollforward.periodCredits, rollforward.periodDebits)
  );
}

export function assembleFinancialStatementTotals(input: {
  collected: readonly StatementCurrencyTotal[];
  expenses: readonly StatementCurrencyTotal[];
  receivable: ReceivableRollforward;
  deposits: DepositLiabilityRollforward;
}): FinancialStatementTotals {
  return {
    collected: sortCurrencyTotals(input.collected),
    expenses: sortCurrencyTotals(input.expenses),
    performanceNet: performanceNet(input.collected, input.expenses),
    receivable: {
      opening: sortCurrencyTotals(input.receivable.opening),
      periodDebits: sortCurrencyTotals(input.receivable.periodDebits),
      periodCredits: sortCurrencyTotals(input.receivable.periodCredits),
      closing: sortCurrencyTotals(input.receivable.closing)
    },
    deposits: {
      opening: sortCurrencyTotals(input.deposits.opening),
      periodCredits: sortCurrencyTotals(input.deposits.periodCredits),
      periodDebits: sortCurrencyTotals(input.deposits.periodDebits),
      closing: sortCurrencyTotals(input.deposits.closing)
    }
  };
}

export function amountForCurrency(
  totals: readonly StatementCurrencyTotal[],
  currencyCode: string
): number {
  const code = normalizeCurrencyCode(currencyCode);
  return totals.find((item) => item.currencyCode === code)?.amount ?? 0;
}
