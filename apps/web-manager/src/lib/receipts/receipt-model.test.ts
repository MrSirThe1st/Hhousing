import { describe, expect, it } from "vitest";
import type { Invoice, InvoicePaymentApplication, Payment } from "@hhousing/domain";
import {
  buildPaymentReceiptRecord,
  buildQuittanceRecord,
  paymentMatchesInvoicePeriod,
  paymentReceiptReference,
  quittanceReference
} from "./receipt-model";

const payment: Payment = {
  id: "pay_abc123",
  organizationId: "org_1",
  leaseId: "lease_1",
  tenantId: "tenant_1",
  amount: 40,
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
  paymentMethod: "mobile_money",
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
  amountPaid: 40,
  status: "partial",
  paidAt: null,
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
  appliedAmount: 40,
  appliedAtIso: "2026-04-06T00:00:00.000Z",
  createdAtIso: "2026-04-06T00:00:00.000Z",
  originalAmount: 112000,
  originalCurrencyCode: "CDF",
  appliedRate: 2800,
  convertedAmount: 40
};

describe("receipt model", () => {
  it("builds a valid payment receipt for a partial confirmed payment", () => {
    const receipt = buildPaymentReceiptRecord({
      payment,
      tenantName: "Ada Lovelace",
      propertyName: "Résidence Horizon",
      unitLabel: "A-12",
      application,
      invoice
    });

    expect(receipt?.validity).toBe("valid");
    expect(receipt?.reference).toBe(paymentReceiptReference(payment));
    expect(receipt?.fx?.originalCurrencyCode).toBe("CDF");
    expect(receipt?.allocationLabel).toContain("INV-2026-000004");
  });

  it("marks cancelled confirmed payments as invalid receipts", () => {
    const receipt = buildPaymentReceiptRecord({
      payment: { ...payment, status: "cancelled" },
      tenantName: "Ada Lovelace",
      propertyName: "Résidence Horizon",
      unitLabel: "A-12",
      application: null,
      invoice
    });

    expect(receipt?.validity).toBe("cancelled");
    expect(receipt?.amount).toBe(40);
    expect(receipt?.currencyCode).toBe("USD");
    expect(receipt?.paidDate).toBe("2026-04-06");
    expect(receipt?.allocationLabel).toContain("Affectation annulée");
    expect(receipt?.allocationLabel).toContain("INV-2026-000004");
  });

  it("issues a quittance only when the invoice is fully settled", () => {
    expect(
      buildQuittanceRecord({
        invoice,
        tenantName: "Ada Lovelace",
        propertyName: "Résidence Horizon",
        unitLabel: "A-12",
        applications: [application]
      })
    ).toBeNull();

    const quittance = buildQuittanceRecord({
      invoice: { ...invoice, status: "paid", amountPaid: 100, paidAt: "2026-04-10" },
      tenantName: "Ada Lovelace",
      propertyName: "Résidence Horizon",
      unitLabel: "A-12",
      applications: [application]
    });

    expect(quittance?.validity).toBe("valid");
    expect(quittance?.reference).toBe(quittanceReference({ ...invoice, invoiceNumber: "INV-2026-000004" }));
  });

  it("keeps a cancelled quittance visible after settlement is reversed", () => {
    const quittance = buildQuittanceRecord({
      invoice,
      tenantName: "Ada Lovelace",
      propertyName: "Résidence Horizon",
      unitLabel: "A-12",
      applications: [],
      cancelledAfterSettlement: true
    });

    expect(quittance?.validity).toBe("cancelled");
  });

  it("matches a manual payment to the invoice period from the due date", () => {
    expect(
      paymentMatchesInvoicePeriod({ ...payment, chargePeriod: null, dueDate: "2026-04-05" }, invoice)
    ).toBe(true);
  });
});
