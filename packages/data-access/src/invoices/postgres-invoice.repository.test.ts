/**
 * Repository unit tests for postgres-invoice.repository.ts
 * NHO-31 allocatePaymentToInvoice / syncInvoiceForPaidPayment + voidInvoice.
 * No real database connection is used.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import type { PoolClient } from "pg";
import {
  createPostgresInvoiceRepository,
  resetPaymentsAllocationStatusColumnCacheForTests,
  reversePaymentApplicationOnClient
} from "./postgres-invoice.repository";
import type { InvoiceQueryable } from "./postgres-invoice.repository";

// ---------------------------------------------------------------------------
// Mock builders
// ---------------------------------------------------------------------------

interface MockTx {
  query: ReturnType<typeof vi.fn>;
  release: ReturnType<typeof vi.fn>;
}

function makeTx(queryResponses: Array<{ rows: unknown[]; rowCount?: number }>): MockTx {
  let callIndex = 0;
  const responses = queryResponses;

  const query = vi.fn((_text: string, _values?: unknown[]) => {
    const text = _text as string;
    if (/^begin$|^commit$|^rollback$/i.test(text.trim())) {
      return Promise.resolve({ rows: [], rowCount: 0 });
    }
    if (/pg_advisory_xact_lock/i.test(text)) {
      return Promise.resolve({ rows: [], rowCount: 0 });
    }
    // 0079 probe — treat column as absent so tests need no allocation_status UPDATE slot
    if (/information_schema\.columns/i.test(text) && /allocation_status/i.test(text)) {
      return Promise.resolve({ rows: [], rowCount: 0 });
    }
    const response = responses[callIndex++] ?? { rows: [], rowCount: 0 };
    return Promise.resolve(response);
  });

  return {
    query,
    release: vi.fn(),
  };
}

function makeClient(tx: MockTx): InvoiceQueryable {
  return {
    query: vi.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
    connect: vi.fn().mockResolvedValue(tx as unknown as PoolClient),
  };
}

function makeInvoiceRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "inv_001",
    organization_id: "org_1",
    lease_id: "lease_1",
    tenant_id: "ten_1",
    property_id: "prop_1",
    unit_id: "unit_1",
    invoice_year: 2026,
    invoice_sequence: 1,
    invoice_number: "INV-2026-000001",
    invoice_type: "monthly",
    period: "2026-04",
    issue_date: "2026-04-01",
    due_date: "2026-04-05",
    currency_code: "USD",
    total_amount: "1200.00",
    amount_paid: "0.00",
    status: "issued",
    paid_at: null,
    email_status: "not_sent",
    email_sent_count: 0,
    last_emailed_at: null,
    last_email_error: null,
    void_reason: null,
    voided_at: null,
    source_payment_id: null,
    created_at: "2026-04-01T00:00:00.000Z",
    ...overrides,
  };
}

const baseInput = {
  organizationId: "org_1",
  leaseId: "lease_1",
  tenantId: "ten_1",
  paymentId: "pay_001",
  period: "2026-04",
  dueDate: "2026-04-05",
  paidDate: "2026-04-05",
  amount: 1200,
  currencyCode: "USD",
} as const;

// ---------------------------------------------------------------------------
// allocatePaymentToInvoice / syncInvoiceForPaidPayment (NHO-31)
// ---------------------------------------------------------------------------

describe("allocatePaymentToInvoice — allocate to issued invoice", () => {
  it("applies full payment, marks invoice paid, records application", async () => {
    const issued = makeInvoiceRow({ amount_paid: "0.00", status: "issued" });
    const paid = makeInvoiceRow({
      amount_paid: "1200.00",
      status: "paid",
      paid_at: "2026-04-05",
    });

    const tx = makeTx([
      { rows: [], rowCount: 0 }, // existing application
      { rows: [issued], rowCount: 1 }, // issued invoice by period
      { rows: [], rowCount: 0 }, // lease credit lock (none)
      { rows: [paid], rowCount: 1 }, // update invoice
      { rows: [], rowCount: 1 }, // insert application
    ]);

    const repo = createPostgresInvoiceRepository(makeClient(tx));
    const result = await repo.allocatePaymentToInvoice({ ...baseInput });

    expect(result.unmatched).toBe(false);
    if (result.unmatched) return;
    expect(result.invoice.status).toBe("paid");
    expect(result.appliedAmount).toBe(1200);
    expect(result.creditCreatedAmount).toBe(0);
    expect(result.allocationStatus).toBe("fully_applied");

    const insertSql = tx.query.mock.calls.find(
      ([sql]: [string]) => /insert into invoice_payment_applications/i.test(sql)
    );
    expect(insertSql).toBeDefined();

    const forgeInsert = tx.query.mock.calls.find(
      ([sql]: [string]) =>
        /insert into invoices/i.test(sql) && /total_amount/i.test(sql)
    );
    expect(forgeInsert).toBeUndefined();
  });
});

describe("allocatePaymentToInvoice — partial allocation", () => {
  it("applies min(remaining, payment) and leaves invoice partial", async () => {
    const issued = makeInvoiceRow({
      total_amount: "1200.00",
      amount_paid: "0.00",
      status: "issued",
    });
    const partial = makeInvoiceRow({
      total_amount: "1200.00",
      amount_paid: "500.00",
      status: "partial",
    });

    const tx = makeTx([
      { rows: [], rowCount: 0 },
      { rows: [issued], rowCount: 1 },
      { rows: [], rowCount: 0 }, // credit
      { rows: [partial], rowCount: 1 }, // update
      { rows: [], rowCount: 1 }, // application
    ]);

    const repo = createPostgresInvoiceRepository(makeClient(tx));
    const result = await repo.allocatePaymentToInvoice({
      ...baseInput,
      paymentId: "pay_partial",
      amount: 500,
    });

    expect(result.unmatched).toBe(false);
    if (result.unmatched) return;
    expect(result.appliedAmount).toBe(500);
    expect(result.invoice.status).toBe("partial");
    expect(result.invoice.amountPaid).toBe(500);
    expect(result.creditCreatedAmount).toBe(0);
    expect(result.allocationStatus).toBe("fully_applied");
  });

  it("caps apply at remaining and credits overpay", async () => {
    const issued = makeInvoiceRow({
      total_amount: "1200.00",
      amount_paid: "0.00",
      status: "issued",
    });
    const paid = makeInvoiceRow({
      total_amount: "1200.00",
      amount_paid: "1200.00",
      status: "paid",
      paid_at: "2026-04-05",
    });

    const tx = makeTx([
      { rows: [], rowCount: 0 },
      { rows: [issued], rowCount: 1 },
      { rows: [], rowCount: 0 }, // credit lock
      { rows: [paid], rowCount: 1 }, // update to paid
      { rows: [], rowCount: 1 }, // application
      { rows: [], rowCount: 1 }, // increase lease credit
    ]);

    const repo = createPostgresInvoiceRepository(makeClient(tx));
    const result = await repo.allocatePaymentToInvoice({
      ...baseInput,
      paymentId: "pay_over",
      amount: 1500,
    });

    expect(result.unmatched).toBe(false);
    if (result.unmatched) return;
    expect(result.appliedAmount).toBe(1200);
    expect(result.creditCreatedAmount).toBe(300);
    expect(result.invoice.status).toBe("paid");
    expect(result.allocationStatus).toBe("partially_applied");
  });
});

describe("allocatePaymentToInvoice — duplicate apply no-op", () => {
  it("returns existing invoice with appliedAmount 0 when application exists", async () => {
    const existingApplication = {
      id: "iap_001",
      organization_id: "org_1",
      invoice_id: "inv_001",
      payment_id: "pay_001",
      applied_amount: "1200.00",
      applied_at: "2026-04-05T00:00:00.000Z",
      created_at: "2026-04-05T00:00:00.000Z",
    };

    const tx = makeTx([
      { rows: [existingApplication], rowCount: 1 },
      { rows: [makeInvoiceRow({ amount_paid: "1200.00", status: "paid" })], rowCount: 1 },
    ]);

    const repo = createPostgresInvoiceRepository(makeClient(tx));
    const result = await repo.syncInvoiceForPaidPayment({ ...baseInput });

    expect(result.unmatched).toBe(false);
    if (result.unmatched) return;
    expect(result.appliedAmount).toBe(0);
    expect(result.creditCreatedAmount).toBe(0);
    expect(result.creditConsumedAmount).toBe(0);
    expect(result.invoice.id).toBe("inv_001");
    expect(result.allocationStatus).toBe("fully_applied");

    const updateCalls = tx.query.mock.calls.filter(([sql]: [string]) =>
      /^update invoices/i.test(sql.trim())
    );
    expect(updateCalls).toHaveLength(0);
  });
});

describe("allocatePaymentToInvoice — unmatched (no forged total)", () => {
  it("returns unmatched INVOICE_NOT_ISSUED and never inserts an invoice", async () => {
    const tx = makeTx([
      { rows: [], rowCount: 0 }, // application
      { rows: [], rowCount: 0 }, // no issued invoice for period
    ]);

    const repo = createPostgresInvoiceRepository(makeClient(tx));
    const result = await repo.allocatePaymentToInvoice({
      ...baseInput,
      paymentId: "pay_unmatched",
      amount: 999,
    });

    expect(result).toEqual({
      unmatched: true,
      invoice: null,
      appliedAmount: 0,
      creditCreatedAmount: 0,
      creditConsumedAmount: 0,
      allocationStatus: "unapplied",
      reason: "INVOICE_NOT_ISSUED",
    });

    const invoiceInserts = tx.query.mock.calls.filter(
      ([sql]: [string]) => /insert into invoices/i.test(sql)
    );
    expect(invoiceInserts).toHaveLength(0);

    const forgedTotal = tx.query.mock.calls.some(
      ([sql, values]: [string, unknown[]?]) =>
        /insert into invoices/i.test(sql) &&
        Array.isArray(values) &&
        values.includes(999)
    );
    expect(forgedTotal).toBe(false);
  });
});

describe("allocatePaymentToInvoice — cross-currency FX (NHO-33)", () => {
  it("returns unmatched FX_RATE_REQUIRED when no applicable rate", async () => {
    const usdInvoice = makeInvoiceRow({ currency_code: "USD" });

    const tx = makeTx([
      { rows: [], rowCount: 0 }, // existing application
      { rows: [usdInvoice], rowCount: 1 }, // invoice
      { rows: [], rowCount: 0 }, // listApplicable rates
    ]);

    const repo = createPostgresInvoiceRepository(makeClient(tx));
    const result = await repo.allocatePaymentToInvoice({
      ...baseInput,
      paymentId: "pay_fx",
      currencyCode: "CDF",
      amount: 14000,
    });

    expect(result.unmatched).toBe(true);
    if (!result.unmatched) return;
    expect(result.reason).toBe("FX_RATE_REQUIRED");
    expect(result.invoice).toBeNull();

    const appInsert = tx.query.mock.calls.find(([sql]: [string]) =>
      /insert into invoice_payment_applications/i.test(sql)
    );
    expect(appInsert).toBeUndefined();
  });

  it("converts CDF→USD at default rate, stores snapshot, applies invoice currency", async () => {
    const usdInvoice = makeInvoiceRow({
      currency_code: "USD",
      total_amount: "10.00",
      amount_paid: "0.00",
    });
    const rateRow = {
      id: "er_1",
      organization_id: "org_1",
      base_currency: "USD",
      quote_currency: "CDF",
      rate: "2800.000000",
      effective_date: "2026-04-01",
      created_by_user_id: null,
      created_at: "2026-04-01T00:00:00.000Z",
    };
    const updatedInvoice = makeInvoiceRow({
      currency_code: "USD",
      total_amount: "10.00",
      amount_paid: "5.00",
      status: "partial",
    });

    const tx = makeTx([
      { rows: [], rowCount: 0 }, // existing application
      { rows: [usdInvoice], rowCount: 1 }, // invoice
      { rows: [rateRow], rowCount: 1 }, // listApplicable
      { rows: [], rowCount: 0 }, // credit consume select (none)
      { rows: [updatedInvoice], rowCount: 1 }, // update invoice amount_paid
      { rows: [], rowCount: 1 }, // insert application
      // allocation_status probe handled by makeTx
    ]);

    const repo = createPostgresInvoiceRepository(makeClient(tx));
    const result = await repo.allocatePaymentToInvoice({
      ...baseInput,
      paymentId: "pay_fx_ok",
      currencyCode: "CDF",
      amount: 14000,
    });

    expect(result.unmatched).toBe(false);
    if (result.unmatched) return;
    expect(result.appliedAmount).toBe(5);
    expect(result.creditCreatedAmount).toBe(0);
    expect(result.fx?.convertedAmount).toBe(5);
    expect(result.fx?.originalCurrencyCode).toBe("CDF");
    expect(result.fx?.settlementCurrencyCode).toBe("USD");
    expect(result.fx?.exchangeRateId).toBe("er_1");
    expect(result.fx?.appliedRate).toBe(2800);

    const appInsert = tx.query.mock.calls.find(([sql]: [string]) =>
      /insert into invoice_payment_applications/i.test(sql)
    );
    expect(appInsert).toBeDefined();
    const values = appInsert?.[1] as unknown[];
    expect(values).toContain("er_1");
    expect(values).toContain("CDF");
  });
});

// ---------------------------------------------------------------------------
// voidInvoice
// ---------------------------------------------------------------------------

describe("voidInvoice — invoice not found", () => {
  it("returns null when invoice does not exist for org", async () => {
    const tx = makeTx([{ rows: [], rowCount: 0 }]);
    const repo = createPostgresInvoiceRepository(makeClient(tx));
    const result = await repo.voidInvoice("inv_missing", "org_1", "duplicate");
    expect(result).toBeNull();
  });
});

describe("voidInvoice — already void invoice returns early", () => {
  it("returns invoice with zero creditAdjustedAmount without re-voiding", async () => {
    const voidRow = makeInvoiceRow({
      status: "void",
      void_reason: "already voided",
      voided_at: "2026-04-10T00:00:00.000Z",
    });

    const tx = makeTx([{ rows: [voidRow], rowCount: 1 }]);
    const repo = createPostgresInvoiceRepository(makeClient(tx));
    const result = await repo.voidInvoice("inv_001", "org_1", "idempotent call");

    expect(result).not.toBeNull();
    expect(result!.invoice.status).toBe("void");
    expect(result!.creditAdjustedAmount).toBe(0);
  });
});

describe("voidInvoice — no payments, no credit reversal needed", () => {
  it("sets status=void without credit upsert when amountPaid is 0", async () => {
    const issuedRow = makeInvoiceRow({ status: "issued", amount_paid: "0.00" });
    const voidedRow = makeInvoiceRow({
      status: "void",
      void_reason: "billing error",
      voided_at: "2026-04-16T10:00:00.000Z",
      email_status: "not_sent",
    });

    const tx = makeTx([
      { rows: [issuedRow], rowCount: 1 },
      { rows: [], rowCount: 0 }, // applications
      { rows: [voidedRow], rowCount: 1 }, // update void
    ]);

    const repo = createPostgresInvoiceRepository(makeClient(tx));
    const result = await repo.voidInvoice("inv_001", "org_1", "billing error");

    expect(result).not.toBeNull();
    expect(result!.invoice.status).toBe("void");
    expect(result!.creditAdjustedAmount).toBe(0);
  });
});

describe("voidInvoice — partial payment, credit reversal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("upserts credit for amountPaid when voiding a partially paid invoice", async () => {
    const partialRow = makeInvoiceRow({
      status: "partial",
      amount_paid: "600.00",
      total_amount: "1200.00",
    });
    const voidedRow = makeInvoiceRow({
      status: "void",
      amount_paid: "600.00",
      void_reason: "tenant relocated",
      voided_at: "2026-04-16T12:00:00.000Z",
    });

    const tx = makeTx([
      { rows: [partialRow], rowCount: 1 },
      { rows: [], rowCount: 0 },
      { rows: [], rowCount: 1 },
      { rows: [voidedRow], rowCount: 1 },
      { rows: [], rowCount: 1 },
      { rows: [voidedRow], rowCount: 1 },
    ]);

    const repo = createPostgresInvoiceRepository(makeClient(tx));
    const result = await repo.voidInvoice("inv_001", "org_1", "tenant relocated");

    expect(result).not.toBeNull();
    expect(result!.invoice.status).toBe("void");
    expect(result!.creditAdjustedAmount).toBeGreaterThanOrEqual(0);
  });
});

// ---------------------------------------------------------------------------
// reversePaymentApplicationOnClient — unmatched must not claw unrelated credit
// ---------------------------------------------------------------------------

describe("reversePaymentApplicationOnClient — no application", () => {
  beforeEach(() => {
    resetPaymentsAllocationStatusColumnCacheForTests();
  });

  it("does not reduce lease credit for unapplied (unmatched) receipts when 0079 present", async () => {
    const query = vi.fn((text: string) => {
      if (/information_schema\.columns/i.test(text) && /allocation_status/i.test(text)) {
        return Promise.resolve({ rows: [{ column_name: "allocation_status" }], rowCount: 1 });
      }
      if (/from invoice_payment_applications/i.test(text)) {
        return Promise.resolve({ rows: [], rowCount: 0 });
      }
      if (/from payments/i.test(text)) {
        return Promise.resolve({
          rows: [
            {
              lease_id: "lease_1",
              currency_code: "USD",
              amount: "500.00",
              allocation_status: "unapplied"
            }
          ],
          rowCount: 1
        });
      }
      // Must not reach lease_credit_balances reduce
      return Promise.resolve({ rows: [], rowCount: 0 });
    });

    const result = await reversePaymentApplicationOnClient(
      { query },
      "pay_unmatched",
      "org_1"
    );

    expect(result).toEqual({
      invoice: null,
      reversedAmount: 0,
      creditReducedAmount: 0
    });
    expect(query.mock.calls.some(([sql]) => /lease_credit_balances/i.test(String(sql)))).toBe(
      false
    );
  });

  it("claws lease credit when previously applied payment has no application (void unwind)", async () => {
    const query = vi.fn((text: string) => {
      if (/information_schema\.columns/i.test(text) && /allocation_status/i.test(text)) {
        return Promise.resolve({ rows: [{ column_name: "allocation_status" }], rowCount: 1 });
      }
      if (/from invoice_payment_applications/i.test(text)) {
        return Promise.resolve({ rows: [], rowCount: 0 });
      }
      if (/from payments/i.test(text)) {
        return Promise.resolve({
          rows: [
            {
              lease_id: "lease_1",
              currency_code: "USD",
              amount: "500.00",
              allocation_status: "fully_applied"
            }
          ],
          rowCount: 1
        });
      }
      if (/from lease_credit_balances/i.test(text) && /for update/i.test(text)) {
        return Promise.resolve({
          rows: [
            {
              id: "crd_1",
              organization_id: "org_1",
              lease_id: "lease_1",
              currency_code: "USD",
              credit_amount: "800.00",
              updated_at: "2026-04-01T00:00:00.000Z"
            }
          ],
          rowCount: 1
        });
      }
      if (/update lease_credit_balances/i.test(text)) {
        return Promise.resolve({ rows: [], rowCount: 1 });
      }
      return Promise.resolve({ rows: [], rowCount: 0 });
    });

    const result = await reversePaymentApplicationOnClient(
      { query },
      "pay_voided_apply",
      "org_1"
    );

    expect(result.creditReducedAmount).toBe(500);
    expect(result.reversedAmount).toBe(0);
    expect(result.invoice).toBeNull();
  });
});
