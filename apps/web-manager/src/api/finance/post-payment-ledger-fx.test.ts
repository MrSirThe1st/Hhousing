import { describe, expect, it, vi } from "vitest";
import { postLedgerAfterPaymentMarkedPaid } from "./post-payment-ledger";
import type { Payment } from "@hhousing/domain";

function payment(overrides: Partial<Payment> = {}): Payment {
  return {
    id: "pay_1",
    organizationId: "org_1",
    leaseId: "lease_1",
    tenantId: "ten_1",
    amount: 14000,
    currencyCode: "CDF",
    dueDate: "2026-04-05",
    paidDate: "2026-04-05",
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

describe("postLedgerAfterPaymentMarkedPaid — NHO-33 FX settlement override", () => {
  it("posts tenant_payment in invoice currency for converted amount", async () => {
    const postEntry = vi.fn().mockResolvedValue({
      ledgerEventId: 1,
      categoryCode: "tenant_payment"
    });

    await postLedgerAfterPaymentMarkedPaid({
      payment: payment(),
      ledger: { postEntry } as never,
      createPublicId: () => "fle_1",
      settlementOverride: {
        amount: 5,
        currencyCode: "USD"
      }
    });

    expect(postEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 5,
        currencyCode: "USD",
        categoryCode: "tenant_payment"
      })
    );
  });
});
