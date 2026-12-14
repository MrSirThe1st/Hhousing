import { describe, expect, it } from "vitest";
import { computeArrearsAging, daysOverdue } from "./arrears-aging";

describe("daysOverdue", () => {
  it("returns 0 when due today", () => {
    expect(daysOverdue("2026-04-10", "2026-04-10")).toBe(0);
  });

  it("returns calendar day delta", () => {
    expect(daysOverdue("2026-03-01", "2026-04-15")).toBe(45);
  });
});

describe("computeArrearsAging", () => {
  it("buckets remaining balances by days past due", () => {
    const result = computeArrearsAging(
      [
        { dueDate: "2026-04-01", remainingAmount: 100, currencyCode: "USD" }, // 14d → 0_30
        { dueDate: "2026-03-01", remainingAmount: 200, currencyCode: "USD" }, // 45d → 31_60
        { dueDate: "2026-02-01", remainingAmount: 300, currencyCode: "usd" }, // 73d → 61_90
        { dueDate: "2025-12-01", remainingAmount: 400, currencyCode: "USD" }, // 135d → 90_plus
        { dueDate: "2026-05-01", remainingAmount: 999, currencyCode: "USD" }, // future — skip
        { dueDate: "2026-04-01", remainingAmount: 0, currencyCode: "USD" } // zero — skip
      ],
      "2026-04-15"
    );

    expect(result.totalInvoiceCount).toBe(4);
    expect(result.buckets.find((b) => b.key === "0_30")).toMatchObject({
      invoiceCount: 1,
      totalsByCurrency: [{ currencyCode: "USD", amount: 100 }]
    });
    expect(result.buckets.find((b) => b.key === "31_60")).toMatchObject({
      invoiceCount: 1,
      totalsByCurrency: [{ currencyCode: "USD", amount: 200 }]
    });
    expect(result.buckets.find((b) => b.key === "61_90")).toMatchObject({
      invoiceCount: 1,
      totalsByCurrency: [{ currencyCode: "USD", amount: 300 }]
    });
    expect(result.buckets.find((b) => b.key === "90_plus")).toMatchObject({
      invoiceCount: 1,
      totalsByCurrency: [{ currencyCode: "USD", amount: 400 }]
    });
    expect(result.totalsByCurrency).toEqual([{ currencyCode: "USD", amount: 1000 }]);
  });

  it("aggregates mixed currencies per bucket", () => {
    const result = computeArrearsAging(
      [
        { dueDate: "2026-04-01", remainingAmount: 50, currencyCode: "USD" },
        { dueDate: "2026-04-05", remainingAmount: 100000, currencyCode: "CDF" }
      ],
      "2026-04-15"
    );

    const bucket = result.buckets.find((b) => b.key === "0_30");
    expect(bucket?.invoiceCount).toBe(2);
    expect(bucket?.totalsByCurrency).toEqual([
      { currencyCode: "CDF", amount: 100000 },
      { currencyCode: "USD", amount: 50 }
    ]);
  });
});
