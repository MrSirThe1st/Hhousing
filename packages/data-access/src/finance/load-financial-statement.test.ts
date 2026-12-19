import { describe, expect, it, vi } from "vitest";
import type { FinanceLedgerRepository } from "./finance-ledger-record.types";
import { loadFinancialStatement } from "./load-financial-statement";

function ledgerStub(): FinanceLedgerRepository {
  return {
    sumCollectedRevenue: vi.fn().mockResolvedValue({
      revenueTotals: [
        { currencyCode: "USD", amount: 100 },
        { currencyCode: "CDF", amount: 280000 }
      ],
      recordedPaymentCount: 2,
      propertyRevenue: [],
      monthlyRevenue: []
    }),
    sumOperatingExpenses: vi.fn().mockResolvedValue({
      totals: [{ currencyCode: "USD", amount: 40 }],
      recordedExpenseCount: 1,
      propertyExpenses: [],
      monthlyExpenses: []
    }),
    sumReceivableBalancesAsOf: vi
      .fn()
      .mockResolvedValueOnce([{ currencyCode: "USD", amount: 200 }])
      .mockResolvedValueOnce([{ currencyCode: "USD", amount: 250 }]),
    sumReceivablePeriodMovements: vi.fn().mockResolvedValue({
      debits: [{ currencyCode: "USD", amount: 100 }],
      credits: [{ currencyCode: "USD", amount: 50 }]
    }),
    sumDepositLiabilityBalancesAsOf: vi
      .fn()
      .mockResolvedValueOnce([{ currencyCode: "USD", amount: 500 }])
      .mockResolvedValueOnce([{ currencyCode: "USD", amount: 800 }]),
    sumDepositLiabilityPeriodMovements: vi.fn().mockResolvedValue({
      credits: [{ currencyCode: "USD", amount: 400 }],
      debits: [{ currencyCode: "USD", amount: 100 }]
    })
  } as unknown as FinanceLedgerRepository;
}

describe("loadFinancialStatement", () => {
  it("assembles currency-grouped ledger totals and roll-forward identities", async () => {
    const ledger = ledgerStub();
    const statement = await loadFinancialStatement(ledger, {
      organizationId: "org-1",
      from: "2026-04-01",
      to: "2026-04-30",
      propertyIds: ["prop-1"],
      includeOrgGeneralExpenses: false
    });

    expect(statement.collected).toEqual([
      { currencyCode: "CDF", amount: 280000 },
      { currencyCode: "USD", amount: 100 }
    ]);
    expect(statement.performanceNet).toEqual([
      { currencyCode: "CDF", amount: 280000 },
      { currencyCode: "USD", amount: 60 }
    ]);
    expect(statement.receivableIdentityOk).toBe(true);
    expect(statement.depositIdentityOk).toBe(true);
    expect(ledger.sumReceivableBalancesAsOf).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ asOf: "2026-04-01", comparison: "lt", propertyIds: ["prop-1"] })
    );
    expect(ledger.sumReceivableBalancesAsOf).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ asOf: "2026-04-30", comparison: "lte" })
    );
  });
});
