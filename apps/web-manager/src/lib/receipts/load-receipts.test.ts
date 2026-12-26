import { describe, expect, it, vi } from "vitest";
import type { Invoice, InvoicePaymentApplication, Payment } from "@hhousing/domain";
import type { LeaseWithTenantView } from "@hhousing/api-contracts";
import { loadReceiptCatalog } from "./load-receipts";
import type { ScopedPortfolioData } from "../operator-scope-portfolio";

const payment: Payment = {
  id: "pay_abc123",
  organizationId: "org_1",
  leaseId: "lease_1",
  tenantId: "tenant_1",
  amount: 100,
  currencyCode: "USD",
  dueDate: "2026-04-05",
  paidDate: "2026-04-06",
  status: "paid",
  note: null,
  paymentKind: "rent",
  billingFrequency: "monthly",
  sourceLeaseChargeTemplateId: null,
  isInitialCharge: false,
  chargePeriod: "2026-04",
  paymentMethod: "cash",
  createdAtIso: "2026-04-01T00:00:00.000Z"
};

const invoice: Invoice = {
  id: "inv_1",
  organizationId: "org_1",
  leaseId: "lease_1",
  tenantId: "tenant_1",
  propertyId: "property_1",
  unitId: "unit_1",
  invoiceYear: 2026,
  invoiceSequence: 4,
  invoiceNumber: "INV-2026-000004",
  invoiceType: "monthly",
  period: "2026-04",
  issueDate: "2026-04-01",
  dueDate: "2026-04-05",
  currencyCode: "USD",
  totalAmount: 100,
  amountPaid: 100,
  status: "paid",
  paidAt: "2026-04-06",
  emailStatus: "not_sent",
  emailSentCount: 0,
  lastEmailedAtIso: null,
  lastEmailError: null,
  voidReason: null,
  voidedAtIso: null,
  sourcePaymentId: null,
  createdAtIso: "2026-04-01T00:00:00.000Z"
};

const application: InvoicePaymentApplication = {
  id: "ipa_1",
  organizationId: "org_1",
  invoiceId: "inv_1",
  paymentId: "pay_abc123",
  appliedAmount: 100,
  appliedAtIso: "2026-04-06T00:00:00.000Z",
  createdAtIso: "2026-04-06T00:00:00.000Z",
  originalAmount: 280000,
  originalCurrencyCode: "CDF",
  appliedRate: 2800,
  convertedAmount: 100
};

const lease = {
  id: "lease_1",
  organizationId: "org_1",
  unitId: "unit_1",
  tenantId: "tenant_1",
  tenantFullName: "Ada Lovelace",
  tenantEmail: "ada@example.com"
} as LeaseWithTenantView;

const scoped: ScopedPortfolioData = {
  properties: [
    {
      property: { id: "property_1", name: "Résidence Horizon" },
      units: [{ id: "unit_1", unitNumber: "A-12" }]
    }
  ] as ScopedPortfolioData["properties"],
  propertyIds: new Set(["property_1"]),
  ownerIds: new Set(),
  unitIds: new Set(["unit_1"]),
  leases: [lease],
  leaseIds: new Set(["lease_1"]),
  tenantIds: new Set(["tenant_1"])
};

function catalogDeps(input: {
  payments: Payment[];
  invoices: Invoice[];
  applications: InvoicePaymentApplication[];
}) {
  return {
    organizationId: "org_1",
    scoped,
    paymentRepository: {
      listPaymentsByOrganizationAndLeaseIds: vi.fn().mockResolvedValue(input.payments)
    } as never,
    invoiceRepository: {
      listInvoices: vi.fn().mockResolvedValue(input.invoices),
      listInvoicePaymentApplications: vi.fn().mockResolvedValue(input.applications)
    } as never,
    leaseRepository: {
      listLeasesByOrganization: vi.fn().mockResolvedValue([lease])
    } as never
  };
}

describe("loadReceiptCatalog reversal integrity", () => {
  it("keeps a cancelled payment receipt with original amount, currency and date", async () => {
    const catalog = await loadReceiptCatalog(
      catalogDeps({
        payments: [{ ...payment, status: "cancelled" }],
        invoices: [{ ...invoice, status: "issued", amountPaid: 0, paidAt: null }],
        applications: []
      })
    );

    expect(catalog.paymentReceipts).toHaveLength(1);
    expect(catalog.paymentReceipts[0]?.validity).toBe("cancelled");
    expect(catalog.paymentReceipts[0]?.amount).toBe(100);
    expect(catalog.paymentReceipts[0]?.currencyCode).toBe("USD");
    expect(catalog.paymentReceipts[0]?.paidDate).toBe("2026-04-06");
    expect(catalog.paymentReceipts[0]?.allocationLabel).toContain("Affectation annulée");
    expect(catalog.paymentReceipts[0]?.fx).toBeNull();
  });

  it("invalidates the quittance after the settling payment is reversed", async () => {
    const catalog = await loadReceiptCatalog(
      catalogDeps({
        payments: [{ ...payment, status: "cancelled" }],
        invoices: [{ ...invoice, status: "issued", amountPaid: 0, paidAt: null }],
        applications: []
      })
    );

    expect(catalog.quittances).toHaveLength(1);
    expect(catalog.quittances[0]?.validity).toBe("cancelled");
    expect(catalog.quittances[0]?.paidAt).toBe("2026-04-06");
    expect(catalog.quittances[0]?.reference).toBe("QUI-INV-2026-000004");
  });

  it("does not invent a cancelled quittance for a reversed partial payment", async () => {
    const catalog = await loadReceiptCatalog(
      catalogDeps({
        payments: [{ ...payment, amount: 40, status: "cancelled" }],
        invoices: [{ ...invoice, status: "issued", amountPaid: 0, paidAt: null }],
        applications: []
      })
    );

    expect(catalog.paymentReceipts[0]?.validity).toBe("cancelled");
    expect(catalog.quittances).toHaveLength(0);
  });

  it("keeps historical FX on a still-applied confirmed payment", async () => {
    const catalog = await loadReceiptCatalog(
      catalogDeps({
        payments: [{ ...payment, amount: 280000, currencyCode: "CDF" }],
        invoices: [invoice],
        applications: [application]
      })
    );

    expect(catalog.paymentReceipts[0]?.fx?.originalCurrencyCode).toBe("CDF");
    expect(catalog.paymentReceipts[0]?.fx?.appliedRate).toBe(2800);
    expect(catalog.quittances[0]?.validity).toBe("valid");
    expect(catalog.quittances[0]?.fxLines).toHaveLength(1);
  });
});
