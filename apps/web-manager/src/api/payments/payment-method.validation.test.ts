import { describe, expect, it } from "vitest";
import { parseCreatePaymentInput, parseMarkPaymentPaidInput } from "@hhousing/api-contracts";

describe("paymentMethod validation (NHO-36)", () => {
  it("accepts optional paymentMethod on create", () => {
    const parsed = parseCreatePaymentInput({
      organizationId: "org_1",
      leaseId: "lease_1",
      tenantId: "ten_1",
      amount: 100,
      currencyCode: "USD",
      dueDate: "2026-04-01",
      note: null,
      paymentMethod: "mobile_money"
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.paymentMethod).toBe("mobile_money");
  });

  it("rejects invalid paymentMethod", () => {
    const parsed = parseCreatePaymentInput({
      organizationId: "org_1",
      leaseId: "lease_1",
      tenantId: "ten_1",
      amount: 100,
      currencyCode: "USD",
      dueDate: "2026-04-01",
      note: null,
      paymentMethod: "cheque"
    });
    expect(parsed.success).toBe(false);
  });

  it("accepts paymentMethod on mark paid", () => {
    const parsed = parseMarkPaymentPaidInput(
      "pay_1",
      { paidDate: "2026-04-02", paymentMethod: "cash" },
      "org_1"
    );
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.paymentMethod).toBe("cash");
  });
});
