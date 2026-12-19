import { describe, expect, it } from "vitest";
import type { ExchangeRateQuotation } from "../fx/types";
import { assembleFinancialStatementTotals } from "./financial-statement";
import { consolidateFinancialStatement, previousIsoDate } from "./reporting-currency";

const usdCdfRate: ExchangeRateQuotation = {
  id: "fx-1",
  organizationId: "org-1",
  baseCurrency: "USD",
  quoteCurrency: "CDF",
  rate: "2800",
  effectiveDate: "2026-03-01",
  createdAtIso: "2026-03-01T00:00:00.000Z",
  createdByUserId: null
};

function mixedStatement() {
  return assembleFinancialStatementTotals({
    collected: [
      { currencyCode: "USD", amount: 100 },
      { currencyCode: "CDF", amount: 280000 }
    ],
    expenses: [{ currencyCode: "USD", amount: 40 }],
    receivable: {
      opening: [{ currencyCode: "CDF", amount: 280000 }],
      periodDebits: [],
      periodCredits: [],
      closing: [{ currencyCode: "CDF", amount: 280000 }]
    },
    deposits: {
      opening: [],
      periodCredits: [],
      periodDebits: [],
      closing: [{ currencyCode: "USD", amount: 50 }]
    }
  });
}

describe("consolidateFinancialStatement", () => {
  it("converts mixed USD/CDF totals with the historical as-of rate and does not add raw amounts", () => {
    const conversion = consolidateFinancialStatement({
      statement: mixedStatement(),
      reportingCurrency: "USD",
      openingRates: [usdCdfRate],
      closingRates: [usdCdfRate],
      from: "2026-04-01",
      to: "2026-04-30"
    });

    expect(previousIsoDate("2026-04-01")).toBe("2026-03-31");
    expect(conversion.available).toBe(true);
    expect(conversion.collected).toBe(200);
    expect(conversion.expenses).toBe(40);
    expect(conversion.performanceNet).toBe(160);
    expect(conversion.receivableOpening).toBe(100);
    expect(conversion.receivableClosing).toBe(100);
    expect(conversion.depositsClosing).toBe(50);
    expect(conversion.collected).not.toBe(280100);
  });

  it("fails closed when a required historical rate is missing", () => {
    const conversion = consolidateFinancialStatement({
      statement: mixedStatement(),
      reportingCurrency: "USD",
      openingRates: [],
      closingRates: [],
      from: "2026-04-01",
      to: "2026-04-30"
    });

    expect(conversion.available).toBe(false);
    expect(conversion.collected).toBeNull();
    expect(conversion.missingPairs.length).toBeGreaterThan(0);
  });

  it("converts period activity at each posted date and does not rewrite history with a later rate", () => {
    const laterRate: ExchangeRateQuotation = {
      ...usdCdfRate,
      id: "fx-2",
      rate: "3500",
      effectiveDate: "2026-04-15",
      createdAtIso: "2026-04-15T00:00:00.000Z"
    };
    const conversion = consolidateFinancialStatement({
      statement: mixedStatement(),
      reportingCurrency: "USD",
      openingRates: [usdCdfRate],
      closingRates: [usdCdfRate, laterRate],
      from: "2026-04-01",
      to: "2026-04-30",
      collectedRows: [
        { date: "2026-04-10", amount: 100, currencyCode: "USD" },
        { date: "2026-04-10", amount: 280000, currencyCode: "CDF" }
      ],
      expenseRows: [{ date: "2026-04-12", amount: 40, currencyCode: "USD" }]
    });

    expect(conversion.available).toBe(true);
    expect(conversion.collected).toBe(200);
    expect(conversion.collected).not.toBe(100 + 280000 / 3500);
  });

  it("does not use a rate that becomes effective after the as-of date", () => {
    const conversion = consolidateFinancialStatement({
      statement: mixedStatement(),
      reportingCurrency: "USD",
      openingRates: [{ ...usdCdfRate, effectiveDate: "2026-05-01" }],
      closingRates: [{ ...usdCdfRate, effectiveDate: "2026-05-01" }],
      from: "2026-04-01",
      to: "2026-04-30"
    });

    expect(conversion.available).toBe(false);
    expect(conversion.collected).toBeNull();
  });
});
