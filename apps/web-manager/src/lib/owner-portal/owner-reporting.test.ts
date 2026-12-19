import { describe, expect, it } from "vitest";
import { assembleFinancialStatementTotals } from "@hhousing/domain";
import { buildOwnerStatementCsv } from "./owner-reporting";

describe("buildOwnerStatementCsv", () => {
  it("writes currency-grouped totals and historical FX columns without blending USD and CDF", () => {
    const statement = assembleFinancialStatementTotals({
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
    });

    const csv = buildOwnerStatementCsv({
      from: "2026-04-01",
      to: "2026-04-30",
      reportingCurrency: "USD",
      reportingConversion: {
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
      },
      statement: {
        ...statement,
        filters: { organizationId: "org-1", from: "2026-04-01", to: "2026-04-30" },
        collectedSummary: {
          revenueTotals: statement.collected,
          recordedPaymentCount: 1,
          propertyRevenue: [],
          monthlyRevenue: []
        },
        expenseSummary: {
          totals: statement.expenses,
          recordedExpenseCount: 0,
          propertyExpenses: [],
          monthlyExpenses: []
        },
        receivableIdentityOk: true,
        depositIdentityOk: true
      },
      revenueLedger: [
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
      expenseLedger: []
    });

    expect(csv).toContain("devise_reporting,USD,converted");
    expect(csv).toContain("revenus_consolides,USD,200");
    expect(csv).toContain("revenus_encaisses,USD,100");
    expect(csv).toContain("revenus_encaisses,CDF,280000");
    expect(csv).not.toContain("280100");
    expect(csv).toContain("280000 CDF");
    expect(csv).toContain("2800");
    expect(csv).toContain("invoice_remaining");
    expect(csv).toContain("50");
  });
});
