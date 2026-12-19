/**
 * Unit tests for postgres-finance-ledger.repository.ts
 * Mocks the pg client — no real database connection.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import type { PoolClient } from "pg";
import { mapPaymentKindToLedgerPost } from "@hhousing/domain";
import {
  createPostgresFinanceLedgerRepository,
  type FinanceLedgerQueryable
} from "./postgres-finance-ledger.repository";
import type { PostLedgerEntryInput } from "@hhousing/domain";

interface MockTx {
  query: ReturnType<typeof vi.fn>;
  release: ReturnType<typeof vi.fn>;
}

function makeEntryRow(overrides: Record<string, unknown> = {}) {
  return {
    ledger_event_id: 42,
    public_id: "fle_001",
    organization_id: "org_1",
    lease_id: "lease_1",
    tenant_id: "ten_1",
    payment_id: "pay_001",
    source_type: "payment",
    source_id: "pay_001",
    entry_type: "charge",
    category_code: "rent_charge",
    account_code: "tenant_receivable",
    direction: "debit",
    amount: "1000.00",
    currency_code: "USD",
    effective_date: "2026-04-01",
    status: "posted",
    reason_code: null,
    reason_text: null,
    created_by_user_id: "user_1",
    created_at: "2026-04-01T00:00:00.000Z",
    ...overrides
  };
}

function makeQueryable(queryImpl: ReturnType<typeof vi.fn>, tx?: MockTx): FinanceLedgerQueryable {
  return {
    query: queryImpl,
    connect: tx
      ? vi.fn().mockResolvedValue(tx as unknown as PoolClient)
      : undefined
  };
}

function baseChargeInput(overrides: Partial<PostLedgerEntryInput> = {}): PostLedgerEntryInput {
  return {
    publicId: "fle_001",
    organizationId: "org_1",
    leaseId: "lease_1",
    tenantId: "ten_1",
    paymentId: "pay_001",
    sourceType: "payment",
    sourceId: "pay_001",
    entryType: "charge",
    categoryCode: "rent_charge",
    accountCode: "tenant_receivable",
    amount: 1000,
    currencyCode: "USD",
    effectiveDate: "2026-04-01",
    createdByUserId: "user_1",
    ...overrides
  };
}

describe("createPostgresFinanceLedgerRepository — postEntry", () => {
  let query: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    query = vi.fn();
  });

  it("posts a new ledger entry (happy path)", async () => {
    // No existing idempotent row, then insert returning
    query
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({ rows: [makeEntryRow()], rowCount: 1 });

    const repo = createPostgresFinanceLedgerRepository(makeQueryable(query));
    const posted = await repo.postEntry(baseChargeInput());

    expect(posted.ledgerEventId).toBe(42);
    expect(posted.publicId).toBe("fle_001");
    expect(posted.entryType).toBe("charge");
    expect(posted.categoryCode).toBe("rent_charge");
    expect(query).toHaveBeenCalledTimes(2);

    const insertSql = String(query.mock.calls[1]?.[0] ?? "");
    expect(insertSql).toMatch(/insert into finance_ledger_entries/i);
    expect(query.mock.calls[1]?.[1]).toEqual(
      expect.arrayContaining(["org_1", "rent_charge", "tenant_receivable"])
    );
  });

  it("returns existing posted entry on idempotent duplicate (no-op)", async () => {
    const existing = makeEntryRow({ ledger_event_id: 7, public_id: "fle_existing" });
    query.mockResolvedValueOnce({ rows: [existing], rowCount: 1 });

    const repo = createPostgresFinanceLedgerRepository(makeQueryable(query));
    const posted = await repo.postEntry(baseChargeInput({ publicId: "fle_new_attempt" }));

    expect(posted.ledgerEventId).toBe(7);
    expect(posted.publicId).toBe("fle_existing");
    expect(query).toHaveBeenCalledTimes(1);
    const sql = String(query.mock.calls[0]?.[0] ?? "");
    expect(sql).toMatch(/select/i);
    expect(sql).not.toMatch(/insert/i);
  });

  it("requires organizationId", async () => {
    const repo = createPostgresFinanceLedgerRepository(makeQueryable(query));
    await expect(
      repo.postEntry(baseChargeInput({ organizationId: "" }))
    ).rejects.toThrow(/organizationId is required/i);
    expect(query).not.toHaveBeenCalled();
  });
});

describe("deposit mapping invariant (domain → ledger shape)", () => {
  it("maps deposit to liability_movement only", () => {
    const mapping = mapPaymentKindToLedgerPost({
      paymentKind: "deposit",
      trigger: "create",
      status: "paid"
    });

    expect(mapping).not.toBeNull();
    expect(mapping?.entryType).toBe("liability_movement");
    expect(mapping?.categoryCode).toBe("deposit_received");
    expect(mapping?.accountCode).toBe("deposit_liability");
    expect(mapping?.entryType).not.toBe("charge");
  });

  it("posts deposit-shaped entry through repository", async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({
        rows: [
          makeEntryRow({
            entry_type: "liability_movement",
            category_code: "deposit_received",
            account_code: "deposit_liability",
            direction: "credit",
            amount: "1500.00"
          })
        ],
        rowCount: 1
      });

    const mapping = mapPaymentKindToLedgerPost({
      paymentKind: "deposit",
      trigger: "mark_paid",
      status: "paid"
    });
    expect(mapping).not.toBeNull();

    const repo = createPostgresFinanceLedgerRepository(makeQueryable(query));
    const posted = await repo.postEntry(
      baseChargeInput({
        publicId: "fle_dep_1",
        entryType: mapping!.entryType,
        categoryCode: mapping!.categoryCode,
        accountCode: mapping!.accountCode,
        direction: mapping!.direction,
        amount: 1500,
        sourceType: "payment",
        sourceId: "pay_dep_1"
      })
    );

    expect(posted.entryType).toBe("liability_movement");
    expect(posted.categoryCode).toBe("deposit_received");
    expect(posted.accountCode).toBe("deposit_liability");
  });
});

describe("voidEntry / reversePostedEntry", () => {
  it("voids a posted entry", async () => {
    const query = vi.fn().mockResolvedValueOnce({
      rows: [makeEntryRow({ status: "voided", reason_code: "cancel" })],
      rowCount: 1
    });
    const repo = createPostgresFinanceLedgerRepository(makeQueryable(query));
    const voided = await repo.voidEntry({
      organizationId: "org_1",
      ledgerEventId: 42,
      reasonCode: "cancel"
    });
    expect(voided.status).toBe("voided");
    const sql = String(query.mock.calls[0]?.[0] ?? "");
    expect(sql).toMatch(/status = 'voided'/i);
  });

  it("posts deposit_received reverse as deposit_refund", async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce({
        rows: [
          makeEntryRow({
            entry_type: "liability_movement",
            category_code: "deposit_received",
            account_code: "deposit_liability",
            direction: "credit",
            source_id: "pay_dep:deposit_received",
            amount: "1500.00"
          })
        ],
        rowCount: 1
      })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({
        rows: [
          makeEntryRow({
            public_id: "fle_rev",
            entry_type: "liability_movement",
            category_code: "deposit_refund",
            account_code: "deposit_liability",
            direction: "debit",
            source_id: "pay_dep:deposit_received:void:fle_rev",
            amount: "1500.00"
          })
        ],
        rowCount: 1
      });

    const repo = createPostgresFinanceLedgerRepository(makeQueryable(query));
    const reversed = await repo.reversePostedEntry({
      organizationId: "org_1",
      ledgerEventId: 42,
      createPublicId: () => "fle_rev"
    });

    expect(reversed.categoryCode).toBe("deposit_refund");
    expect(reversed.direction).toBe("debit");
    expect(reversed.sourceId).toBe("pay_dep:deposit_received:void:fle_rev");
  });

  it("rejects operating_expense reverse (void+repost required)", async () => {
    const query = vi.fn().mockResolvedValueOnce({
      rows: [
        makeEntryRow({
          entry_type: "charge",
          category_code: "operating_expense_charge",
          account_code: "operating_expense",
          direction: "debit"
        })
      ],
      rowCount: 1
    });
    const repo = createPostgresFinanceLedgerRepository(makeQueryable(query));
    await expect(
      repo.reversePostedEntry({
        organizationId: "org_1",
        ledgerEventId: 42,
        createPublicId: () => "fle_rev"
      })
    ).rejects.toThrow(/OPERATING_EXPENSE_REVERSE_UNSUPPORTED/);
  });
});

describe("reporting aggregates", () => {
  it("sumCollectedRevenue queries tenant_payment credits only", async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce({
        rows: [{ currency_code: "USD", amount: "500", entry_count: 2 }],
        rowCount: 1
      })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 });

    const repo = createPostgresFinanceLedgerRepository(makeQueryable(query));
    const summary = await repo.sumCollectedRevenue({
      organizationId: "org_1",
      from: "2026-04-01",
      to: "2026-04-30"
    });

    expect(summary.revenueTotals).toEqual([{ currencyCode: "USD", amount: 500 }]);
    expect(summary.recordedPaymentCount).toBe(2);
    const sql = String(query.mock.calls[0]?.[0] ?? "");
    expect(sql).toMatch(/tenant_payment/);
    expect(sql).toMatch(/status = 'posted'/);
  });

  it("sumDashboardCollectedInPeriod ignores non-posted", async () => {
    const query = vi.fn().mockResolvedValueOnce({
      rows: [{ amount: "250" }],
      rowCount: 1
    });
    const repo = createPostgresFinanceLedgerRepository(makeQueryable(query));
    const amount = await repo.sumDashboardCollectedInPeriod(
      "org_1",
      "USD",
      "2026-04-01",
      "2026-05-01"
    );
    expect(amount).toBe(250);
    const sql = String(query.mock.calls[0]?.[0] ?? "");
    expect(sql).toMatch(/tenant_payment/);
    expect(sql).not.toMatch(/from payments/i);
  });

  it("sumOrgDepositLiabilityBalance nets credits and debits", async () => {
    const query = vi.fn().mockResolvedValueOnce({
      rows: [{ currency_code: "USD", amount: "750" }],
      rowCount: 1
    });
    const repo = createPostgresFinanceLedgerRepository(makeQueryable(query));
    const totals = await repo.sumOrgDepositLiabilityBalance("org_1");
    expect(totals).toEqual([{ currencyCode: "USD", amount: 750 }]);
    const sql = String(query.mock.calls[0]?.[0] ?? "");
    expect(sql).toMatch(/deposit_liability/);
  });

  it("sumReceivableBalancesAsOf uses signed posted tenant_receivable before from", async () => {
    const query = vi.fn().mockResolvedValueOnce({
      rows: [{ currency_code: "USD", amount: "200" }],
      rowCount: 1
    });
    const repo = createPostgresFinanceLedgerRepository(makeQueryable(query));
    const totals = await repo.sumReceivableBalancesAsOf({
      organizationId: "org_1",
      asOf: "2026-04-01",
      comparison: "lt",
      propertyIds: ["prop_1"]
    });
    expect(totals).toEqual([{ currencyCode: "USD", amount: 200 }]);
    const sql = String(query.mock.calls[0]?.[0] ?? "");
    expect(sql).toMatch(/tenant_receivable/);
    expect(sql).toMatch(/effective_date </);
    expect(sql).toMatch(/status = 'posted'/);
    expect(query.mock.calls[0]?.[1]).toEqual(["org_1", "2026-04-01", ["prop_1"]]);
  });

  it("sumOperatingExpenses scopes owner properties and can exclude org-general rows", async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 });
    const repo = createPostgresFinanceLedgerRepository(makeQueryable(query));
    await repo.sumOperatingExpenses({
      organizationId: "org_1",
      from: "2026-04-01",
      to: "2026-04-30",
      propertyIds: ["prop_1"],
      includeOrgGeneralExpenses: false
    });
    const sql = String(query.mock.calls[0]?.[0] ?? "");
    expect(sql).toMatch(/operating_expense_charge/);
    expect(sql).toMatch(/e.property_id = any/);
    expect(sql).toMatch(/e.property_id is not null/);
    expect(sql).not.toMatch(/lease_id = any/);
  });

  it("empty propertyIds matches nothing", async () => {
    const query = vi.fn().mockResolvedValueOnce({
      rows: [],
      rowCount: 0
    });
    const repo = createPostgresFinanceLedgerRepository(makeQueryable(query));
    await repo.sumReceivableBalancesAsOf({
      organizationId: "org_1",
      asOf: "2026-04-01",
      comparison: "lte",
      propertyIds: []
    });
    const sql = String(query.mock.calls[0]?.[0] ?? "");
    expect(sql).toMatch(/and false/);
  });
});
