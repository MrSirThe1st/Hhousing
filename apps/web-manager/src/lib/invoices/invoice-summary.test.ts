import { describe, expect, it } from "vitest";
import type { Invoice, LeaseCreditBalance } from "@hhousing/domain";
import { summarizeInvoicesByCurrency } from "./invoice-summary";

function invoice(overrides: Partial<Invoice>): Invoice {
  return {
    id: "inv_1",
    organizationId: "org_1",
    leaseId: "lease_1",
    tenantId: "tenant_1",
    propertyId: "property_1",
    unitId: "unit_1",
    invoiceYear: 2025,
    invoiceSequence: 1,
    invoiceNumber: "INV-2025-000001",
    invoiceType: "monthly",
    period: "2025-12",
    issueDate: "2025-12-01",
    dueDate: "2025-12-05",
    currencyCode: "USD",
    totalAmount: 100,
    amountPaid: 0,
    status: "issued",
    paidAt: null,
    emailStatus: "not_sent",
    emailSentCount: 0,
    lastEmailedAtIso: null,
    lastEmailError: null,
    voidReason: null,
    voidedAtIso: null,
    sourcePaymentId: null,
    createdAtIso: "2025-12-01T00:00:00.000Z",
    ...overrides
  };
}

describe("summarizeInvoicesByCurrency", () => {
  it("keeps USD and CDF outstanding totals separate", () => {
    const credits: LeaseCreditBalance[] = [
      {
        id: "crd_usd",
        organizationId: "org_1",
        leaseId: "lease_1",
        currencyCode: "USD",
        creditAmount: 10,
        updatedAtIso: "2026-01-01T00:00:00.000Z"
      },
      {
        id: "crd_cdf",
        organizationId: "org_1",
        leaseId: "lease_2",
        currencyCode: "CDF",
        creditAmount: 5000,
        updatedAtIso: "2026-01-01T00:00:00.000Z"
      }
    ];

    const summary = summarizeInvoicesByCurrency(
      [
        invoice({ id: "inv_usd", leaseId: "lease_1", currencyCode: "USD", totalAmount: 100, amountPaid: 40 }),
        invoice({
          id: "inv_cdf",
          leaseId: "lease_2",
          currencyCode: "CDF",
          totalAmount: 200000,
          amountPaid: 50000,
          invoiceYear: 2026
        }),
        invoice({
          id: "inv_void",
          leaseId: "lease_1",
          currencyCode: "USD",
          totalAmount: 80,
          status: "void",
          voidReason: "erreur",
          voidedAtIso: "2026-01-02T00:00:00.000Z"
        })
      ],
      credits
    );

    expect(summary).toEqual([
      { currencyCode: "CDF", billed: 200000, collected: 50000, outstanding: 150000, creditTotal: 5000, netDue: 145000 },
      { currencyCode: "USD", billed: 100, collected: 40, outstanding: 60, creditTotal: 10, netDue: 50 }
    ]);
  });
});
