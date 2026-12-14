import { describe, expect, it, vi } from "vitest";
import type { Payment } from "@hhousing/domain";
import type { FinanceLedgerRepository } from "@hhousing/data-access";
import {
  deriveOperationalBalancesFromPayments,
  reconcileLeaseDualRun
} from "./finance-ledger-reconcile";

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

describe("deriveOperationalBalancesFromPayments", () => {
  it("excludes deposits from receivable and treats paid deposits as liability", () => {
    const balances = deriveOperationalBalancesFromPayments([
      payment({ id: "r1", amount: 500, status: "pending", paymentKind: "rent" }),
      payment({ id: "r2", amount: 200, status: "overdue", paymentKind: "fee" }),
      payment({
        id: "d1",
        amount: 1500,
        status: "paid",
        paymentKind: "deposit",
        paidDate: "2026-01-01"
      }),
      payment({
        id: "d2",
        amount: 100,
        status: "pending",
        paymentKind: "deposit"
      })
    ]);

    expect(balances.receivable).toBe(700);
    expect(balances.depositLiability).toBe(1500);
  });

  it("subtracts deposit refund from liability", () => {
    const balances = deriveOperationalBalancesFromPayments(
      [
        payment({
          id: "d1",
          amount: 1000,
          status: "paid",
          paymentKind: "deposit",
          paidDate: "2026-01-01"
        })
      ],
      { depositRefundAmount: 250 }
    );
    expect(balances.depositLiability).toBe(750);
  });
});

describe("reconcileLeaseDualRun", () => {
  it("matches when ledger balances equal operational projections", async () => {
    const ledger = {
      postEntry: vi.fn(),
      postEntries: vi.fn(),
      findBySource: vi.fn(),
      findBySourcePrefix: vi.fn(),
      findPostedByPaymentId: vi.fn(),
      getLatestEventId: vi.fn(),
      sumLeaseReceivableBalance: vi.fn().mockResolvedValue({
        leaseId: "lease-1",
        organizationId: "org-1",
        currencyCode: "USD",
        receivableBalance: 100
      }),
      sumDepositLiabilityBalance: vi.fn().mockResolvedValue({
        leaseId: "lease-1",
        organizationId: "org-1",
        currencyCode: "USD",
        liabilityBalance: 500
      }),
      sumOrgDepositLiabilityBalance: vi.fn(),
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
    } as unknown as FinanceLedgerRepository;

    const result = await reconcileLeaseDualRun({
      organizationId: "org-1",
      leaseId: "lease-1",
      payments: [
        payment({ amount: 100, status: "pending", paymentKind: "rent" }),
        payment({
          amount: 500,
          status: "paid",
          paymentKind: "deposit",
          paidDate: "2026-01-01"
        })
      ],
      ledger
    });

    expect(result.match).toBe(true);
    expect(result.receivable.match).toBe(true);
    expect(result.depositLiability.match).toBe(true);
  });

  it("flags mismatch when ledger receivable drifts", async () => {
    const ledger = {
      postEntry: vi.fn(),
      postEntries: vi.fn(),
      findBySource: vi.fn(),
      findBySourcePrefix: vi.fn(),
      findPostedByPaymentId: vi.fn(),
      getLatestEventId: vi.fn(),
      sumLeaseReceivableBalance: vi.fn().mockResolvedValue({
        leaseId: "lease-1",
        organizationId: "org-1",
        currencyCode: "USD",
        receivableBalance: 90
      }),
      sumDepositLiabilityBalance: vi.fn().mockResolvedValue({
        leaseId: "lease-1",
        organizationId: "org-1",
        currencyCode: "USD",
        liabilityBalance: 0
      }),
      sumOrgDepositLiabilityBalance: vi.fn(),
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
    } as unknown as FinanceLedgerRepository;

    const result = await reconcileLeaseDualRun({
      organizationId: "org-1",
      leaseId: "lease-1",
      payments: [payment({ amount: 100, status: "pending" })],
      ledger
    });

    expect(result.match).toBe(false);
    expect(result.receivable.match).toBe(false);
    expect(result.receivable.difference).toBe(10);
  });
});
