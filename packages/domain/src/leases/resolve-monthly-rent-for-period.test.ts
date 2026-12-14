import { describe, expect, it } from "vitest";
import {
  periodStartDate,
  resolveMonthlyRentForPeriod
} from "./resolve-monthly-rent-for-period";

describe("periodStartDate", () => {
  it("returns first day of period", () => {
    expect(periodStartDate("2026-04")).toBe("2026-04-01");
  });

  it("rejects invalid period", () => {
    expect(() => periodStartDate("2026-13")).toThrow("INVALID_PERIOD");
  });
});

describe("resolveMonthlyRentForPeriod", () => {
  it("falls back to lease rent when no terms", () => {
    expect(
      resolveMonthlyRentForPeriod({
        period: "2026-04",
        fallbackMonthlyRent: 1000,
        terms: []
      })
    ).toBe(1000);
  });

  it("uses latest term with effective_date <= period start", () => {
    expect(
      resolveMonthlyRentForPeriod({
        period: "2026-06",
        fallbackMonthlyRent: 1000,
        terms: [
          { effectiveDate: "2026-01-01", monthlyRentAmount: 1000 },
          { effectiveDate: "2026-05-01", monthlyRentAmount: 1200 },
          { effectiveDate: "2026-07-01", monthlyRentAmount: 1400 }
        ]
      })
    ).toBe(1200);
  });

  it("does not apply a future-effective term to an earlier period", () => {
    expect(
      resolveMonthlyRentForPeriod({
        period: "2026-04",
        fallbackMonthlyRent: 1000,
        terms: [{ effectiveDate: "2026-05-01", monthlyRentAmount: 1500 }]
      })
    ).toBe(1000);
  });
});
