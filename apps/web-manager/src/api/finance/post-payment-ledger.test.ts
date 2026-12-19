import { describe, expect, it, vi } from "vitest";
import type { Expense, Payment, PostedLedgerEntry } from "@hhousing/domain";
import type { FinanceLedgerRepository } from "@hhousing/data-access";
import {
  buildMoveOutClosureSnapshot,
  hashClosureSnapshot,
  postLedgerAfterPaymentCreated,
  postLedgerAfterPaymentMarkedPaid,
  postLedgerForDepositRefund,
  postLedgerForExpense,
  postLedgerForPaymentEvent
} from "./post-payment-ledger";

function payment(overrides: Partial<Payment> = {}): Payment {
  return {
    id: "pay-1",
    organizationId: "org-1",
    leaseId: "lease-1",
    tenantId: "tenant-1",
    amount: 100,
    currencyCode: "USD",
    dueDate: "2026-04-01",
    paidDate: null,
    status: "pending",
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

function posted(overrides: Partial<PostedLedgerEntry> = {}): PostedLedgerEntry {
  return {
    ledgerEventId: 10,
    publicId: "fle-1",
    organizationId: "org-1",
    leaseId: "lease-1",
    tenantId: "tenant-1",
    paymentId: "pay-1",
    sourceType: "payment",
    sourceId: "pay-1:charge",
    entryType: "charge",
    categoryCode: "rent_charge",
    accountCode: "tenant_receivable",
    direction: "debit",
    amount: 100,
    currencyCode: "USD",
    effectiveDate: "2026-04-01",
    status: "posted",
    reasonCode: null,
    reasonText: null,
    createdByUserId: null,
    createdAtIso: "2026-04-01T00:00:00.000Z",
    ...overrides
  };
}

function ledgerMock(postEntry = vi.fn()): FinanceLedgerRepository {
  return {
    postEntry,
    postEntries: vi.fn(),
    findBySource: vi.fn(),
    findBySourcePrefix: vi.fn(),
    findPostedByPaymentId: vi.fn(),
    getLatestEventId: vi.fn(),
    sumLeaseReceivableBalance: vi.fn(),
    sumDepositLiabilityBalance: vi.fn(),
    sumOrgDepositLiabilityBalance: vi.fn(),
    sumReceivableBalancesAsOf: vi.fn(),
    sumReceivablePeriodMovements: vi.fn(),
    sumDepositLiabilityBalancesAsOf: vi.fn(),
    sumDepositLiabilityPeriodMovements: vi.fn(),
    listEntriesUpToEventId: vi.fn(),
    voidEntry: vi.fn(),
    reversePostedEntry: vi.fn(),
    sumCollectedRevenue: vi.fn(),
    sumDepositLiabilityActivity: vi.fn(),
    sumOperatingExpenses: vi.fn(),
    listRevenueLedgerPage: vi.fn(),
    listExpenseLedgerPage: vi.fn(),
    sumDashboardCollectedInPeriod: vi.fn(),
    sumDashboardCollectedByMonth: vi.fn()
  };
}

describe("postLedgerForPaymentEvent", () => {
  it("posts rent create as charge with :charge source_id", async () => {
    const postEntry = vi.fn().mockResolvedValue(posted());
    await postLedgerForPaymentEvent({
      payment: payment(),
      trigger: "create",
      ledger: ledgerMock(postEntry),
      createPublicId: () => "fle-1"
    });

    expect(postEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceType: "payment",
        sourceId: "pay-1:charge",
        entryType: "charge",
        categoryCode: "rent_charge",
        direction: "debit"
      })
    );
  });

  it("skips pending deposit create", async () => {
    const postEntry = vi.fn();
    const result = await postLedgerForPaymentEvent({
      payment: payment({ paymentKind: "deposit", status: "pending" }),
      trigger: "create",
      ledger: ledgerMock(postEntry),
      createPublicId: () => "fle-1"
    });
    expect(result).toBeNull();
    expect(postEntry).not.toHaveBeenCalled();
  });

  it("skips create charge when issued invoice already owns the period", async () => {
    const postEntry = vi.fn();
    const result = await postLedgerForPaymentEvent({
      payment: payment(),
      trigger: "create",
      ledger: ledgerMock(postEntry),
      createPublicId: () => "fle-1",
      skipChargeBecauseIssuedInvoice: true
    });
    expect(result).toBeNull();
    expect(postEntry).not.toHaveBeenCalled();
  });

  it("posts deposit mark_paid as deposit_received", async () => {
    const postEntry = vi.fn().mockResolvedValue(
      posted({
        categoryCode: "deposit_received",
        entryType: "liability_movement",
        sourceId: "pay-1:deposit_received"
      })
    );
    await postLedgerForPaymentEvent({
      payment: payment({ paymentKind: "deposit", status: "paid", paidDate: "2026-04-02" }),
      trigger: "mark_paid",
      ledger: ledgerMock(postEntry),
      createPublicId: () => "fle-1"
    });

    expect(postEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceId: "pay-1:deposit_received",
        categoryCode: "deposit_received",
        accountCode: "deposit_liability",
        direction: "credit"
      })
    );
  });
});

describe("postLedgerAfterPaymentCreated", () => {
  it("posts charge then payment for create-as-paid non-deposit", async () => {
    const postEntry = vi.fn()
      .mockResolvedValueOnce(posted())
      .mockResolvedValueOnce(
        posted({
          entryType: "payment",
          categoryCode: "tenant_payment",
          sourceId: "pay-1:payment",
          direction: "credit"
        })
      );

    const result = await postLedgerAfterPaymentCreated({
      payment: payment({ status: "paid", paidDate: "2026-04-01" }),
      ledger: ledgerMock(postEntry),
      createPublicId: () => "fle-x"
    });

    expect(result).toHaveLength(2);
    expect(postEntry).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ sourceId: "pay-1:charge", entryType: "charge" })
    );
    expect(postEntry).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ sourceId: "pay-1:payment", entryType: "payment" })
    );
  });

  it("posts only deposit_received for create-as-paid deposit", async () => {
    const postEntry = vi.fn().mockResolvedValue(
      posted({ categoryCode: "deposit_received", entryType: "liability_movement" })
    );

    const result = await postLedgerAfterPaymentCreated({
      payment: payment({
        paymentKind: "deposit",
        status: "paid",
        paidDate: "2026-04-01"
      }),
      ledger: ledgerMock(postEntry),
      createPublicId: () => "fle-x"
    });

    expect(result).toHaveLength(1);
    expect(postEntry).toHaveBeenCalledTimes(1);
    expect(postEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceId: "pay-1:deposit_received",
        categoryCode: "deposit_received"
      })
    );
  });
});

describe("postLedgerAfterPaymentMarkedPaid", () => {
  it("posts tenant_payment for rent", async () => {
    const postEntry = vi.fn().mockResolvedValue(posted({ categoryCode: "tenant_payment" }));
    await postLedgerAfterPaymentMarkedPaid({
      payment: payment({ status: "paid", paidDate: "2026-04-05" }),
      ledger: ledgerMock(postEntry),
      createPublicId: () => "fle-1"
    });
    expect(postEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceId: "pay-1:payment",
        categoryCode: "tenant_payment",
        direction: "credit"
      })
    );
  });
});

describe("postLedgerForExpense", () => {
  const expense: Expense = {
    id: "exp-1",
    organizationId: "org-1",
    propertyId: "prop-1",
    unitId: null,
    title: "Plumbing",
    category: "maintenance",
    vendorName: null,
    payeeName: null,
    amount: 50,
    currencyCode: "USD",
    expenseDate: "2026-04-03",
    note: null,
    createdAtIso: "2026-04-03T00:00:00.000Z"
  };

  it("posts operating_expense_charge with expense source", async () => {
    const postEntry = vi.fn().mockResolvedValue(posted({ categoryCode: "operating_expense_charge" }));

    await postLedgerForExpense({
      expense,
      ledger: ledgerMock(postEntry),
      createPublicId: () => "fle-exp"
    });

    expect(postEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceType: "expense",
        sourceId: "exp-1",
        categoryCode: "operating_expense_charge",
        accountCode: "operating_expense",
        entryType: "charge",
        direction: "debit"
      })
    );
  });

  it("fail-hard throws when expense ledger catalog/post fails", async () => {
    const postEntry = vi.fn().mockRejectedValue(
      new Error("finance ledger category operating_expense_charge is not active or does not exist")
    );

    await expect(
      postLedgerForExpense({
        expense,
        ledger: ledgerMock(postEntry),
        createPublicId: () => "fle-exp"
      })
    ).rejects.toThrow(/operating_expense_charge/);
  });
});

describe("voidAndRepostLedgerForExpense / voidLedgerEntriesForPaymentCancel", () => {
  const sampleExpense: Expense = {
    id: "exp-1",
    organizationId: "org-1",
    propertyId: "prop-1",
    unitId: null,
    title: "Plumbing",
    category: "maintenance",
    vendorName: null,
    payeeName: null,
    amount: 50,
    currencyCode: "USD",
    expenseDate: "2026-04-03",
    note: null,
    createdAtIso: "2026-04-03T00:00:00.000Z"
  };

  it("voids then reposts expense ledger on update path", async () => {
    const {
      voidAndRepostLedgerForExpense
    } = await import("./post-payment-ledger");

    const voidEntry = vi.fn().mockResolvedValue(
      posted({ status: "voided", categoryCode: "operating_expense_charge" })
    );
    const postEntry = vi.fn().mockResolvedValue(
      posted({ categoryCode: "operating_expense_charge", amount: 75 })
    );
    const findBySource = vi.fn().mockResolvedValue([
      posted({
        ledgerEventId: 9,
        status: "posted",
        categoryCode: "operating_expense_charge",
        sourceId: "exp-1"
      })
    ]);

    const result = await voidAndRepostLedgerForExpense({
      expense: { ...sampleExpense, amount: 75 },
      ledger: {
        ...ledgerMock(postEntry),
        voidEntry,
        findBySource
      },
      createPublicId: () => "fle-exp-2"
    });

    expect(voidEntry).toHaveBeenCalledWith(
      expect.objectContaining({ ledgerEventId: 9, reasonCode: "expense_update" })
    );
    expect(postEntry).toHaveBeenCalled();
    expect(result.amount).toBe(75);
  });

  it("voids posted payment ledger rows on cancel", async () => {
    const { voidLedgerEntriesForPaymentCancel } = await import("./post-payment-ledger");
    const voidEntry = vi.fn().mockResolvedValue(posted({ status: "voided" }));
    const findPostedByPaymentId = vi.fn().mockResolvedValue([
      posted({ ledgerEventId: 1, categoryCode: "rent_charge" }),
      posted({ ledgerEventId: 2, categoryCode: "tenant_payment" })
    ]);

    const voided = await voidLedgerEntriesForPaymentCancel({
      organizationId: "org-1",
      paymentId: "pay-1",
      ledger: {
        ...ledgerMock(vi.fn()),
        voidEntry,
        findPostedByPaymentId
      }
    });

    expect(voided).toHaveLength(2);
    expect(voidEntry).toHaveBeenCalledTimes(2);
  });

  it("voids invoice charge and applied payment settlements on invoice void helper", async () => {
    const { voidLedgerEntriesForInvoice } = await import("./post-payment-ledger");
    const voidEntry = vi.fn().mockResolvedValue(posted({ status: "voided" }));
    const findBySource = vi.fn().mockResolvedValue([]);
    const findPostedByPaymentId = vi.fn().mockResolvedValue([
      posted({ ledgerEventId: 7, categoryCode: "tenant_payment" })
    ]);

    const voided = await voidLedgerEntriesForInvoice({
      organizationId: "org-1",
      invoiceId: "inv-1",
      ledgerChargeEventId: 3,
      legacyChargeLinked: false,
      appliedPaymentIds: ["pay-1"],
      ledger: {
        ...ledgerMock(vi.fn()),
        voidEntry,
        findBySource,
        findPostedByPaymentId
      }
    });

    expect(voidEntry).toHaveBeenCalledWith(
      expect.objectContaining({ ledgerEventId: 3, reasonCode: "invoice_void" })
    );
    expect(voidEntry).toHaveBeenCalledWith(
      expect.objectContaining({ ledgerEventId: 7, reasonCode: "invoice_void" })
    );
    expect(voided.length).toBeGreaterThanOrEqual(2);
  });
});

describe("postLedgerForDepositRefund + closure snapshot", () => {
  it("posts deposit_refund debit and skips zero amount", async () => {
    const postEntry = vi.fn().mockResolvedValue(
      posted({
        categoryCode: "deposit_refund",
        entryType: "liability_movement",
        direction: "debit"
      })
    );
    const ledger = ledgerMock(postEntry);

    expect(
      await postLedgerForDepositRefund({
        organizationId: "org-1",
        leaseId: "lease-1",
        moveOutId: "mvo-1",
        refundAmount: 0,
        currencyCode: "USD",
        effectiveDate: "2026-08-01",
        ledger,
        createPublicId: () => "fle-r"
      })
    ).toBeNull();
    expect(postEntry).not.toHaveBeenCalled();

    await postLedgerForDepositRefund({
      organizationId: "org-1",
      leaseId: "lease-1",
      moveOutId: "mvo-1",
      refundAmount: 750,
      currencyCode: "USD",
      effectiveDate: "2026-08-01",
      ledger,
      createPublicId: () => "fle-r"
    });
    expect(postEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceType: "move_out",
        sourceId: "mvo-1:deposit_refund",
        categoryCode: "deposit_refund",
        direction: "debit",
        amount: 750
      })
    );
  });

  it("hashes closure snapshots stably", async () => {
    const entries = [
      posted({ ledgerEventId: 2, publicId: "b" }),
      posted({ ledgerEventId: 1, publicId: "a" })
    ];
    const hashA = hashClosureSnapshot(entries);
    const hashB = hashClosureSnapshot([...entries]);
    expect(hashA).toBe(hashB);
    expect(hashA).toMatch(/^[a-f0-9]{64}$/);

    const ledger = ledgerMock();
    (ledger.getLatestEventId as ReturnType<typeof vi.fn>).mockResolvedValue(2);
    (ledger.listEntriesUpToEventId as ReturnType<typeof vi.fn>).mockResolvedValue(entries);

    const result = await buildMoveOutClosureSnapshot({
      organizationId: "org-1",
      leaseId: "lease-1",
      ledger
    });
    expect(result.closureLedgerEventId).toBe(2);
    expect(result.hash).toBe(hashClosureSnapshot(entries));
  });
});
