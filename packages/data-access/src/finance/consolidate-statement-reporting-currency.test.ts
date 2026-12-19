import { describe, expect, it, vi } from "vitest";
import { assembleFinancialStatementTotals } from "@hhousing/domain";
import { consolidateStatementReportingCurrency } from "./consolidate-statement-reporting-currency";
import type { LoadedFinancialStatement } from "./load-financial-statement";

function statement(): LoadedFinancialStatement {
  const totals = assembleFinancialStatementTotals({
    collected: [
      { currencyCode: "USD", amount: 100 },
      { currencyCode: "CDF", amount: 280000 }
    ],
    expenses: [],
    receivable: { opening: [], periodDebits: [], periodCredits: [], closing: [] },
    deposits: { opening: [], periodCredits: [], periodDebits: [], closing: [] }
  });
  return {
    ...totals,
    filters: { organizationId: "org-1", from: "2026-04-01", to: "2026-04-30" },
    collectedSummary: {
      revenueTotals: totals.collected,
      recordedPaymentCount: 2,
      propertyRevenue: [],
      monthlyRevenue: []
    },
    expenseSummary: {
      totals: [],
      recordedExpenseCount: 0,
      propertyExpenses: [],
      monthlyExpenses: []
    },
    receivableIdentityOk: true,
    depositIdentityOk: true
  };
}

describe("consolidateStatementReportingCurrency", () => {
  it("loads historical USD/CDF rates and converts collected rows at their posted dates", async () => {
    const rates = {
      listApplicable: vi.fn().mockResolvedValue([
        {
          id: "fx-1",
          organizationId: "org-1",
          baseCurrency: "USD",
          quoteCurrency: "CDF",
          rate: "2800",
          effectiveDate: "2026-04-01",
          createdAtIso: "2026-04-01T00:00:00.000Z",
          createdByUserId: null
        }
      ])
    };
    const ledger = {
      listRevenueLedgerPage: vi.fn().mockResolvedValue({
        rows: [
          { paidDate: "2026-04-10", amount: 100, currencyCode: "USD" },
          { paidDate: "2026-04-11", amount: 280000, currencyCode: "CDF" }
        ],
        nextCursor: null
      }),
      listExpenseLedgerPage: vi.fn().mockResolvedValue({ rows: [], nextCursor: null })
    };

    const conversion = await consolidateStatementReportingCurrency(
      statement(),
      "USD",
      rates as never,
      ledger as never
    );

    expect(conversion.available).toBe(true);
    expect(conversion.collected).toBe(200);
    expect(rates.listApplicable).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: "org-1", asOfDate: "2026-03-31" })
    );
    expect(rates.listApplicable).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: "org-1", asOfDate: "2026-04-30" })
    );
  });

  it("fails closed when collected rows do not reconcile to the posted statement totals", async () => {
    const rates = { listApplicable: vi.fn().mockResolvedValue([]) };
    const ledger = {
      listRevenueLedgerPage: vi.fn().mockResolvedValue({
        rows: [{ paidDate: "2026-04-10", amount: 50, currencyCode: "USD" }],
        nextCursor: null
      }),
      listExpenseLedgerPage: vi.fn().mockResolvedValue({ rows: [], nextCursor: null })
    };

    const conversion = await consolidateStatementReportingCurrency(
      statement(),
      "USD",
      rates as never,
      ledger as never
    );

    expect(conversion.available).toBe(false);
    expect(conversion.collected).toBeNull();
  });
});
