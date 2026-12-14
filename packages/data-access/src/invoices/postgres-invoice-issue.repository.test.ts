/**
 * NHO-30 issueInvoice repository tests (mocked pg client).
 * Covers new charge post vs legacy period charge link.
 */

import { describe, it, expect, vi } from "vitest";
import type { PoolClient } from "pg";
import { createPostgresInvoiceRepository } from "./postgres-invoice.repository";
import type { InvoiceQueryable } from "./postgres-invoice.repository";

interface MockTx {
  query: ReturnType<typeof vi.fn>;
  release: ReturnType<typeof vi.fn>;
}

function makeTx(queryHandler: (text: string, values?: unknown[]) => { rows: unknown[]; rowCount?: number }): MockTx {
  const query = vi.fn((text: string, values?: unknown[]) => {
    if (/^begin$|^commit$|^rollback$/i.test(text.trim())) {
      return Promise.resolve({ rows: [], rowCount: 0 });
    }
    if (/pg_advisory_xact_lock/i.test(text)) {
      return Promise.resolve({ rows: [], rowCount: 0 });
    }
    return Promise.resolve(queryHandler(text, values));
  });

  return { query, release: vi.fn() };
}

function makeClient(tx: MockTx): InvoiceQueryable {
  return {
    query: vi.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
    connect: vi.fn().mockResolvedValue(tx as unknown as PoolClient)
  };
}

function invoiceRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "inv_new",
    organization_id: "org_1",
    lease_id: "lease_1",
    tenant_id: "ten_1",
    property_id: "prop_1",
    unit_id: "unit_1",
    invoice_year: 2026,
    invoice_sequence: 3,
    invoice_number: "INV-2026-000003",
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
    ledger_charge_event_id: null,
    legacy_charge_linked: false,
    created_at: "2026-04-01T00:00:00.000Z",
    ...overrides
  };
}

describe("issueInvoice", () => {
  it("links legacy payment charge and skips new ledger post", async () => {
    let lineInserts = 0;
    let ledgerInserts = 0;

    const tx = makeTx((text) => {
      if (/from invoices[\s\S]*period = \$3[\s\S]*status <> 'void'/i.test(text)) {
        return { rows: [] };
      }
      if (/from leases l[\s\S]*join units u/i.test(text)) {
        return {
          rows: [{ tenant_id: "ten_1", unit_id: "unit_1", property_id: "prop_1" }]
        };
      }
      if (/next_sequence/i.test(text)) {
        return { rows: [{ next_sequence: 3 }] };
      }
      if (/insert into invoices/i.test(text)) {
        return { rows: [invoiceRow()] };
      }
      if (/insert into invoice_line_items/i.test(text)) {
        lineInserts += 1;
        return { rows: [], rowCount: 1 };
      }
      if (/from finance_ledger_entries fle[\s\S]*join payments p/i.test(text)) {
        return {
          rows: [
            {
              ledger_event_id: 42,
              payment_id: "pay_legacy",
              amount: "1200.00",
              currency_code: "USD",
              category_code: "rent_charge"
            }
          ]
        };
      }
      if (/insert into finance_ledger_entries/i.test(text)) {
        ledgerInserts += 1;
        return { rows: [] };
      }
      if (/update invoices[\s\S]*ledger_charge_event_id/i.test(text)) {
        return {
          rows: [
            invoiceRow({
              ledger_charge_event_id: 42,
              legacy_charge_linked: true
            })
          ]
        };
      }
      return { rows: [] };
    });

    const repo = createPostgresInvoiceRepository(makeClient(tx));
    const result = await repo.issueInvoice({
      organizationId: "org_1",
      leaseId: "lease_1",
      period: "2026-04",
      issueDate: "2026-04-01",
      dueDate: "2026-04-05",
      currencyCode: "USD",
      totalAmount: 1200,
      lines: [
        {
          lineType: "rent",
          description: "Loyer 04/2026",
          amount: 1200,
          currencyCode: "USD",
          sourceLeaseChargeTemplateId: null,
          sortOrder: 0
        }
      ],
      createLedgerPublicId: () => "fle_should_not_post"
    });

    expect(result.legacyChargeLinked).toBe(true);
    expect(result.ledgerChargeEventId).toBe(42);
    expect(result.invoice.legacyChargeLinked).toBe(true);
    expect(lineInserts).toBe(1);
    expect(ledgerInserts).toBe(0);
  });

  it("posts invoice charge when no legacy period charge exists", async () => {
    let ledgerInserts = 0;

    const tx = makeTx((text) => {
      if (/from invoices[\s\S]*period = \$3[\s\S]*status <> 'void'/i.test(text)) {
        return { rows: [] };
      }
      if (/from leases l[\s\S]*join units u/i.test(text)) {
        return {
          rows: [{ tenant_id: "ten_1", unit_id: "unit_1", property_id: "prop_1" }]
        };
      }
      if (/next_sequence/i.test(text)) {
        return { rows: [{ next_sequence: 3 }] };
      }
      if (/insert into invoices/i.test(text)) {
        return { rows: [invoiceRow()] };
      }
      if (/insert into invoice_line_items/i.test(text)) {
        return { rows: [], rowCount: 1 };
      }
      if (/from finance_ledger_entries fle[\s\S]*join payments p/i.test(text)) {
        return { rows: [] };
      }
      if (/from finance_ledger_entries[\s\S]*source_type = \$2/i.test(text)) {
        return { rows: [] };
      }
      if (/insert into finance_ledger_entries/i.test(text)) {
        ledgerInserts += 1;
        return {
          rows: [
            {
              ledger_event_id: 77,
              public_id: "fle_new",
              organization_id: "org_1",
              lease_id: "lease_1",
              tenant_id: "ten_1",
              payment_id: null,
              source_type: "invoice",
              source_id: "inv_new:charge:rent:0",
              entry_type: "charge",
              category_code: "rent_charge",
              account_code: "tenant_receivable",
              direction: "debit",
              amount: "1200.00",
              currency_code: "USD",
              effective_date: "2026-04-05",
              status: "posted",
              reason_code: null,
              reason_text: "Invoice INV-2026-000003 2026-04",
              created_by_user_id: null,
              created_at: "2026-04-01T00:00:00.000Z"
            }
          ]
        };
      }
      if (/update invoices[\s\S]*ledger_charge_event_id/i.test(text)) {
        return {
          rows: [
            invoiceRow({
              ledger_charge_event_id: 77,
              legacy_charge_linked: false
            })
          ]
        };
      }
      return { rows: [] };
    });

    const repo = createPostgresInvoiceRepository(makeClient(tx));
    const result = await repo.issueInvoice({
      organizationId: "org_1",
      leaseId: "lease_1",
      period: "2026-04",
      issueDate: "2026-04-01",
      dueDate: "2026-04-05",
      currencyCode: "USD",
      totalAmount: 1200,
      lines: [
        {
          lineType: "rent",
          description: "Loyer 04/2026",
          amount: 1200,
          currencyCode: "USD",
          sourceLeaseChargeTemplateId: null,
          sortOrder: 0
        }
      ],
      createLedgerPublicId: () => "fle_new"
    });

    expect(result.legacyChargeLinked).toBe(false);
    expect(result.ledgerChargeEventId).toBe(77);
    expect(ledgerInserts).toBe(1);
  });

  it("rejects duplicate non-void invoice for same lease+period", async () => {
    const tx = makeTx((text) => {
      if (/from invoices[\s\S]*period = \$3[\s\S]*status <> 'void'/i.test(text)) {
        return { rows: [invoiceRow({ id: "inv_existing" })] };
      }
      return { rows: [] };
    });

    const repo = createPostgresInvoiceRepository(makeClient(tx));
    await expect(
      repo.issueInvoice({
        organizationId: "org_1",
        leaseId: "lease_1",
        period: "2026-04",
        issueDate: "2026-04-01",
        dueDate: "2026-04-05",
        currencyCode: "USD",
        totalAmount: 1200,
        lines: [],
        createLedgerPublicId: () => "fle_x"
      })
    ).rejects.toThrow("INVOICE_ALREADY_ISSUED_FOR_PERIOD");
  });
});
