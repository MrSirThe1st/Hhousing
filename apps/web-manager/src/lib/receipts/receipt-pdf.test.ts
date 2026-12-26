import { describe, expect, it } from "vitest";
import { buildReceiptPdf } from "./receipt-pdf";
import type { PaymentReceiptRecord } from "./receipt-model";

const receipt: PaymentReceiptRecord = {
  id: "payment:pay_1",
  kind: "payment",
  reference: "REC-2026-pay_1",
  validity: "valid",
  paymentId: "pay_1",
  leaseId: "lease_1",
  tenantId: "tenant_1",
  tenantName: "Ada Lovelace",
  propertyName: "Résidence Horizon",
  unitLabel: "A-12",
  paidDate: "2026-04-06",
  amount: 40,
  currencyCode: "USD",
  paymentKind: "rent",
  paymentKindLabel: "Loyer",
  paymentMethodLabel: "Espèces",
  allocationLabel: "INV-2026-000004 · 2026-04 · 40 USD",
  invoiceNumber: "INV-2026-000004",
  invoicePeriod: "2026-04",
  appliedAmount: 40,
  fx: {
    originalAmount: 112000,
    originalCurrencyCode: "CDF",
    appliedRate: 2800,
    convertedAmount: 40,
    settlementCurrencyCode: "USD"
  }
};

describe("buildReceiptPdf", () => {
  it("renders a PDF document from a confirmed payment receipt", () => {
    const pdf = buildReceiptPdf(receipt, "Haraka Property");
    expect(pdf.subarray(0, 5).toString("utf8")).toBe("%PDF-");
    expect(pdf.toString("utf8")).toContain("REC-2026-pay_1");
  });
});
