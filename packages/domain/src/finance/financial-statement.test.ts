import { describe, expect, it } from "vitest";
import {
  assembleFinancialStatementTotals,
  depositIdentityHolds,
  performanceNet,
  receivableIdentityHolds,
  subtractCurrencyTotals
} from "./financial-statement";

describe("financial statement currency math", () => {
  it("does not blend USD and CDF", () => {
    const net = performanceNet(
      [
        { currencyCode: "USD", amount: 100 },
        { currencyCode: "CDF", amount: 280000 }
      ],
      [{ currencyCode: "USD", amount: 40 }]
    );

    expect(net).toEqual([
      { currencyCode: "CDF", amount: 280000 },
      { currencyCode: "USD", amount: 60 }
    ]);
  });

  it("keeps signed receivable and deposit roll-forwards", () => {
    const statement = assembleFinancialStatementTotals({
      collected: [{ currencyCode: "usd", amount: 50 }],
      expenses: [{ currencyCode: "USD", amount: 10 }],
      receivable: {
        opening: [{ currencyCode: "USD", amount: 200 }],
        periodDebits: [{ currencyCode: "USD", amount: 100 }],
        periodCredits: [{ currencyCode: "USD", amount: 50 }],
        closing: [{ currencyCode: "USD", amount: 250 }]
      },
      deposits: {
        opening: [{ currencyCode: "CDF", amount: 1000 }],
        periodCredits: [{ currencyCode: "CDF", amount: 500 }],
        periodDebits: [{ currencyCode: "CDF", amount: 200 }],
        closing: [{ currencyCode: "CDF", amount: 1300 }]
      }
    });

    expect(statement.collected).toEqual([{ currencyCode: "USD", amount: 50 }]);
    expect(statement.performanceNet).toEqual([{ currencyCode: "USD", amount: 40 }]);
    expect(receivableIdentityHolds(statement.receivable)).toBe(true);
    expect(depositIdentityHolds(statement.deposits)).toBe(true);
  });

  it("treats a credit receivable as a signed balance", () => {
    expect(
      subtractCurrencyTotals(
        [{ currencyCode: "USD", amount: 10 }],
        [{ currencyCode: "USD", amount: 25 }]
      )
    ).toEqual([{ currencyCode: "USD", amount: -15 }]);
  });
});
