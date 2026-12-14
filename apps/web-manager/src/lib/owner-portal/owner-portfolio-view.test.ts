import { describe, expect, it } from "vitest";
import type { Payment } from "@hhousing/domain";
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

describe("buildOwnerPortfolioView deposit exclusion", () => {
  it("excludes deposits from paid and monthly income totals", () => {
    const bundle = {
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
      ]
    } as unknown as OwnerPortfolioBundle;

    const view = buildOwnerPortfolioView(bundle);
    expect(view.paidAmount).toBe(1000);
    expect(view.paidFromLedger).toBe(false);
    expect(view.monthlyIncomeRows).toEqual([
      expect.objectContaining({ period: "2026-04", amount: 1000 })
    ]);
  });

  it("uses ledger income overlay for paid totals (including explicit zero)", () => {
    const bundle = {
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
      payments: [payment({ id: "rent-1", amount: 1000, paymentKind: "rent" })]
    } as unknown as OwnerPortfolioBundle;

    const view = buildOwnerPortfolioView(bundle, {
      paidAmount: 0,
      paidByPropertyId: { "prop-1": 0 },
      monthlyIncome: []
    });

    expect(view.paidAmount).toBe(0);
    expect(view.paidFromLedger).toBe(true);
    expect(view.propertyRows[0]?.paidAmount).toBe(0);
    expect(view.monthlyIncomeRows).toEqual([]);
  });
});
