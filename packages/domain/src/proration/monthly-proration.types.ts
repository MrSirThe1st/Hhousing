export interface MonthlyProrationInput {
  startDate: string;
  monthlyRentAmount: number;
}

export interface MonthlyEndProrationInput {
  /** Inclusive last occupied day (YYYY-MM-DD). */
  endDate: string;
  monthlyRentAmount: number;
}

export interface MonthlyProrationResult {
  isProrated: boolean;
  proratedAmount: number;
  coveredDayCount: number;
  totalDayCount: number;
  /**
   * Move-in: first day of the next full billing month.
   * Move-out: first day of the final (possibly partial) month.
   */
  regularBillingStartDate: string;
  label: string;
}
