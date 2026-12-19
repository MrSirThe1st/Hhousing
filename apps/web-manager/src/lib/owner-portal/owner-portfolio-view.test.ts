import { describe, expect, it } from "vitest";
import type { Payment } from "@hhousing/domain";
import { assembleFinancialStatementTotals } from "@hhousing/domain";
import { buildOwnerPortfolioView } from "./owner-portfolio-view";
import type { OwnerPortfolioBundle } from "./owner-portfolio";

function payment(overrides: Partial<Payment> = {}): Payment {
  return {
    id: "pay-1",
    organizationId: "org-1",
    leaseId: "lease-1",
    tenantId: "tenant-1",
    amount: 1000,
    currencyCode: "USD",
    dueDate: "2026-04-01",
    paidDate: "2026-04-01",
    status: "paid",
    note: null,
    paymentKind: "rent",
    billingFrequency: "monthly",
    sourceLeaseChargeTemplateId: null,
    isInitialCharge: false,
    chargePeriod: "2026-04",
    paymentMethod: null,
    createdAtIso: "2026-04-01T00:00:00.000Z",
    ...overrides
  };
}

function bundle(overrides: Partial<OwnerPortfolioBundle> = {}): OwnerPortfolioBundle {
  const statement = assembleFinancialStatementTotals({
    collected: [],
    expenses: [],
    receivable: { opening: [], periodDebits: [], periodCredits: [], closing: [] },
    deposits: { opening: [], periodCredits: [], periodDebits: [], closing: [] }
  });

  return {
    owners: [],
    properties: [
      {
        property: {
          id: "prop-1",
          organizationId: "org-1",
          name: "Villa",
          addressLine1: null,
          city: null,
          countryCode: null,
          createdAtIso: "2026-01-01T00:00:00.000Z"
        },
        units: [
          {
            id: "unit-1",
            propertyId: "prop-1",
            organizationId: "org-1",
            unitNumber: "A1",
            status: "occupied",
            currencyCode: "USD",
            createdAtIso: "2026-01-01T00:00:00.000Z"
          }
        ]
      }
    ],
    leases: [
      {
        id: "lease-1",
        organizationId: "org-1",
        unitId: "unit-1",
        tenantId: "tenant-1",
        startDate: "2026-01-01",
        endDate: null,
        monthlyRentAmount: 1000,
        currencyCode: "USD",
        depositAmount: 2000,
        status: "active",
        tenantFullName: "Ada",
        tenantEmail: null
      }
    ],
    payments: [
      payment({ id: "rent-1", amount: 1000, paymentKind: "rent" }),
      payment({
        id: "dep-1",
        amount: 2000,
        paymentKind: "deposit",
        paidDate: "2026-01-01"
      })
    ],
    report: {
      from: "2026-04-01",
      to: "2026-04-30",
      reportingCurrency: "USD",
      scopes: [],
      statement: {
        ...statement,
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
      },
      collectedByPropertyId: {},
      expensesByPropertyId: {},
      monthlyCollected: [],
      revenueLedger: [],
      expenseLedger: []
    },
    ...overrides
  } as unknown as OwnerPortfolioBundle;
}

describe("buildOwnerPortfolioView ledger-primary totals", () => {
  it("does not fall back to paid operational payments when the ledger is empty", () => {
    const view = buildOwnerPortfolioView(bundle());
    expect(view.paidTotals).toEqual([]);
    expect(view.propertyRows[0]?.paidTotals).toEqual([]);
    expect(view.monthlyIncomeRows).toEqual([]);
  });

  it("keeps mixed USD and CDF collected totals separate", () => {
    const statement = assembleFinancialStatementTotals({
      collected: [
        { currencyCode: "USD", amount: 100 },
        { currencyCode: "CDF", amount: 280000 }
      ],
      expenses: [{ currencyCode: "USD", amount: 20 }],
      receivable: { opening: [], periodDebits: [], periodCredits: [], closing: [] },
      deposits: { opening: [], periodCredits: [], periodDebits: [], closing: [] }
    });
    const view = buildOwnerPortfolioView(
      bundle({
        report: {
          ...bundle().report,
          statement: {
            ...bundle().report.statement,
            ...statement
          },
          collectedByPropertyId: {
            "prop-1": [
              { currencyCode: "USD", amount: 100 },
              { currencyCode: "CDF", amount: 280000 }
            ]
          }
        }
      })
    );

    expect(view.paidTotals).toEqual([
      { currencyCode: "CDF", amount: 280000 },
      { currencyCode: "USD", amount: 100 }
    ]);
    expect(view.performanceTotals).toEqual([
      { currencyCode: "CDF", amount: 280000 },
      { currencyCode: "USD", amount: 80 }
    ]);
  });
});
