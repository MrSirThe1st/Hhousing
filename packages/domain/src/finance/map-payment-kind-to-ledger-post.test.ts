import { describe, expect, it } from "vitest";
import { mapPaymentKindToLedgerPost } from "./map-payment-kind-to-ledger-post";

describe("mapPaymentKindToLedgerPost", () => {
  it("maps rent create to rent_charge on tenant_receivable", () => {
    expect(
      mapPaymentKindToLedgerPost({
        paymentKind: "rent",
        trigger: "create",
        status: "pending"
      })
    ).toEqual({
      entryType: "charge",
      categoryCode: "rent_charge",
      accountCode: "tenant_receivable",
      direction: "debit"
    });
  });

  it("maps prorated_rent create to prorated_rent_charge", () => {
    expect(
      mapPaymentKindToLedgerPost({
        paymentKind: "prorated_rent",
        trigger: "create",
        status: "pending"
      })
    ).toEqual({
      entryType: "charge",
      categoryCode: "prorated_rent_charge",
      accountCode: "tenant_receivable",
      direction: "debit"
    });
  });

  it("maps fee and other create to fee_charge", () => {
    expect(
      mapPaymentKindToLedgerPost({
        paymentKind: "fee",
        trigger: "create",
        status: "pending"
      })?.categoryCode
    ).toBe("fee_charge");

    expect(
      mapPaymentKindToLedgerPost({
        paymentKind: "other",
        trigger: "create",
        status: "overdue"
      })?.categoryCode
    ).toBe("fee_charge");
  });

  it("maps non-deposit mark_paid to tenant_payment credit", () => {
    expect(
      mapPaymentKindToLedgerPost({
        paymentKind: "rent",
        trigger: "mark_paid",
        status: "paid"
      })
    ).toEqual({
      entryType: "payment",
      categoryCode: "tenant_payment",
      accountCode: "tenant_receivable",
      direction: "credit"
    });
  });

  it("never maps deposit to charge or revenue", () => {
    const createPaid = mapPaymentKindToLedgerPost({
      paymentKind: "deposit",
      trigger: "create",
      status: "paid"
    });
    expect(createPaid).toEqual({
      entryType: "liability_movement",
      categoryCode: "deposit_received",
      accountCode: "deposit_liability",
      direction: "credit"
    });
    expect(createPaid?.entryType).not.toBe("charge");
    expect(createPaid?.accountCode).not.toBe("tenant_receivable");

    const markPaid = mapPaymentKindToLedgerPost({
      paymentKind: "deposit",
      trigger: "mark_paid",
      status: "paid"
    });
    expect(markPaid?.entryType).toBe("liability_movement");
    expect(markPaid?.categoryCode).toBe("deposit_received");
  });

  it("defers pending deposit create until mark_paid", () => {
    expect(
      mapPaymentKindToLedgerPost({
        paymentKind: "deposit",
        trigger: "create",
        status: "pending"
      })
    ).toBeNull();

    expect(
      mapPaymentKindToLedgerPost({
        paymentKind: "deposit",
        trigger: "mark_paid",
        status: "paid"
      })
    ).toEqual({
      entryType: "liability_movement",
      categoryCode: "deposit_received",
      accountCode: "deposit_liability",
      direction: "credit"
    });
  });

  it("returns null for cancelled payments", () => {
    expect(
      mapPaymentKindToLedgerPost({
        paymentKind: "rent",
        trigger: "create",
        status: "cancelled"
      })
    ).toBeNull();
  });
});
