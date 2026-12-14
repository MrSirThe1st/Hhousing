import { describe, expect, it } from "vitest";
import { buildMoveOutProrationSuggestion } from "./move-out-proration";

describe("buildMoveOutProrationSuggestion", () => {
  it("suggests prorated final-month rent before month end", () => {
    const result = buildMoveOutProrationSuggestion(
      { monthlyRentAmount: 310, currencyCode: "USD" },
      "2026-01-10"
    );
    expect(result.isProrated).toBe(true);
    expect(result.coveredDayCount).toBe(10);
    expect(result.totalDayCount).toBe(31);
    expect(result.proratedAmount).toBe(100);
  });

  it("returns non-prorated when departure is last day of month", () => {
    const result = buildMoveOutProrationSuggestion(
      { monthlyRentAmount: 300, currencyCode: "USD" },
      "2026-04-30"
    );
    expect(result.isProrated).toBe(false);
    expect(result.proratedAmount).toBe(0);
  });
});
