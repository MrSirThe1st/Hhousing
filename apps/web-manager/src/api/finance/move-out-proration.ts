import {
  calculateMonthlyProrationForEnd,
  type MonthlyProrationResult
} from "@hhousing/domain";

export interface MoveOutProrationLeaseLike {
  monthlyRentAmount: number;
  currencyCode: string;
}

/**
 * Pure helper: suggested final-month rent proration for move-out departure date.
 * Does not create a payment — callers may surface it on the move-out view.
 */
export function buildMoveOutProrationSuggestion(
  lease: MoveOutProrationLeaseLike,
  departureDate: string
): MonthlyProrationResult {
  return calculateMonthlyProrationForEnd({
    endDate: departureDate,
    monthlyRentAmount: lease.monthlyRentAmount
  });
}
