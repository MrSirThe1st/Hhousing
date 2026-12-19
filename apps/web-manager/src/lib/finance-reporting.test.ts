import { describe, expect, it } from "vitest";
import { assembleFinancialStatementTotals } from "@hhousing/domain";
import { buildFinanceReportCsv, normalizeFinanceFilters } from "./finance-reporting";
import type { ExpenseDataset, RevenueDataset } from "./finance-reporting.types";

describe("normalizeFinanceFilters", () => {
  it("uses a deterministic clock for default periods", () => {
    const filters = normalizeFinanceFilters(undefined, new Date("2026-04-15T00:00:00.000Z"));
    expect(filters.from).toBe("2025-05-01");
    expect(filters.to).toBe("2026-04-30");
    expect(filters.ownerId).toBeNull();
  });
});

describe("buildFinanceReportCsv", () => {
  it("writes one currency row per total and does not blend USD with CDF", () => {
    const statement = {
      ...assembleFinancialStatementTotals({
        collected: [
          { currencyCode: "USD", amount: 100 },
          { currencyCode: "CDF", amount: 280000 }
        ],
        expenses: [{ currencyCode: "USD", amount: 40 }],
        receivable: {
          opening: [{ currencyCode: "USD", amount: 10 }],
          periodDebits: [{ currencyCode: "USD", amount: 5 }],
          periodCredits: [{ currencyCode: "USD", amount: 5 }],
          closing: [{ currencyCode: "USD", amount: 10 }]
        },
        deposits: {
          opening: [],
          periodCredits: [{ currencyCode: "USD", amount: 50 }],
          periodDebits: [],
          closing: [{ currencyCode: "USD", amount: 50 }]
        }
      }),
      filters: { organizationId: "org-1", from: "2026-04-01", to: "2026-04-30" },
      collectedSummary: {
        revenueTotals: [],
        recordedPaymentCount: 0,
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

    const revenueDataset = {
      filters: { propertyId: null, ownerId: null, from: "2026-04-01", to: "2026-04-30" },
      propertyOptions: [],
      revenueTotals: statement.collected,
      depositLiabilityTotals: statement.deposits.closing,
      monthlyRevenue: [],
      propertyRevenue: [],
      ledger: [
        {
          paymentId: "pay-1",
          propertyId: "prop-1",
          propertyName: "Villa",
          unitNumber: "A1",
          tenantName: "Ada",
          paidDate: "2026-04-10",
          dueDate: "2026-04-01",
          paymentKind: "rent",
          currencyCode: "USD",
          amount: 100,
          note: null,
          originalAmount: 280000,
          originalCurrencyCode: "CDF",
          appliedRate: 2800,
          exchangeRateId: "fx-1",
          convertedAmount: 100,
          rateSelectedAtIso: "2026-04-10T08:00:00.000Z",
          invoiceRemainingAmount: 50,
          invoiceCurrencyCode: "USD",
          fxMismatch: false
        }
      ],
      recordedPaymentCount: 1,
      recordedDepositCount: 0
    } as RevenueDataset;

    const expenseDataset = {
      filters: revenueDataset.filters,
      propertyOptions: [],
      propertyUnitOptions: [],
      expenseTotals: statement.expenses,
      monthlyExpenses: [],
      propertyExpenses: [],
      ledger: [],
      recordedExpenseCount: 0
    } as ExpenseDataset;

    const csv = buildFinanceReportCsv(revenueDataset, expenseDataset, statement, "USD", {
      reportingCurrency: "USD",
      openingAsOfDate: "2026-03-31",
      closingAsOfDate: "2026-04-30",
      available: true,
      missingPairs: [],
      ratesUsed: [],
      collected: 200,
      expenses: 40,
      performanceNet: 160,
      receivableOpening: 10,
      receivableClosing: 10,
      depositsOpening: 0,
      depositsClosing: 50
    });
    expect(csv).toContain("devise_reporting,converted,USD");
    expect(csv).toContain("revenus_consolides,consolidated,USD,200");
    expect(csv).toContain("revenus,total,USD,100");
    expect(csv).toContain("revenus,total,CDF,280000");
    expect(csv).not.toContain("280100");
    expect(csv).toContain("CDF");
    expect(csv).toContain("2800");
    expect(csv).toContain("fx_original_amount");
    expect(csv).toContain("invoice_remaining");
  });
});
