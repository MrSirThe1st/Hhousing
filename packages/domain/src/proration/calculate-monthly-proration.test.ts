import { describe, expect, it } from "vitest";
import {
  calculateMonthlyProration,
  calculateMonthlyProrationForEnd
} from "./calculate-monthly-proration";

describe("calculateMonthlyProration (move-in)", () => {
  it("treats day-1 start as full month", () => {
    const result = calculateMonthlyProration({
      startDate: "2026-03-01",
      monthlyRentAmount: 1000
    });
    expect(result.isProrated).toBe(false);
    expect(result.proratedAmount).toBe(0);
    expect(result.coveredDayCount).toBe(31);
  });

  it("prorates mid-month start by days remaining", () => {
    const result = calculateMonthlyProration({
      startDate: "2026-02-15",
      monthlyRentAmount: 2800
    });
    expect(result.isProrated).toBe(true);
    expect(result.totalDayCount).toBe(28);
    expect(result.coveredDayCount).toBe(14);
    expect(result.proratedAmount).toBe(1400);
    expect(result.regularBillingStartDate).toBe("2026-03-01");
  });
});

describe("calculateMonthlyProrationForEnd (move-out)", () => {
  it("treats last day of month as full month", () => {
    const result = calculateMonthlyProrationForEnd({
      endDate: "2026-04-30",
      monthlyRentAmount: 900
    });
    expect(result.isProrated).toBe(false);
    expect(result.proratedAmount).toBe(0);
    expect(result.coveredDayCount).toBe(30);
    expect(result.regularBillingStartDate).toBe("2026-04-01");
  });

  it("prorates early move-out by days occupied", () => {
    const result = calculateMonthlyProrationForEnd({
      endDate: "2026-04-10",
      monthlyRentAmount: 900
    });
    expect(result.isProrated).toBe(true);
    expect(result.totalDayCount).toBe(30);
    expect(result.coveredDayCount).toBe(10);
    expect(result.proratedAmount).toBe(300);
    expect(result.label).toContain("fin");
  });

  it("uses shared day-count formula in February", () => {
    const result = calculateMonthlyProrationForEnd({
      endDate: "2026-02-14",
      monthlyRentAmount: 2800
    });
    expect(result.totalDayCount).toBe(28);
    expect(result.coveredDayCount).toBe(14);
    expect(result.proratedAmount).toBe(1400);
  });
});
