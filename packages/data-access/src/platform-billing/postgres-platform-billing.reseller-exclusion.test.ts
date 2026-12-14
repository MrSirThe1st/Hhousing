/**
 * Assert Haraka-direct SaaS billing paths exclude reseller portfolio orgs.
 */

import { describe, expect, it, vi } from "vitest";
import type { Pool } from "pg";
import { createPostgresPlatformBillingRepository } from "./postgres-platform-billing.repository";

function makePool(queryImpl: ReturnType<typeof vi.fn>): Pool {
  return {
    query: queryImpl,
    connect: vi.fn()
  } as unknown as Pool;
}

describe("platform billing — reseller org SaaS exclusion", () => {
  it("listOrganizationUsage filters reseller_id is null", async () => {
    const query = vi.fn(async () => ({ rows: [], rowCount: 0 }));
    const repo = createPostgresPlatformBillingRepository(makePool(query));

    await repo.listOrganizationUsage();

    const sql = String(query.mock.calls[0]?.[0] ?? "");
    expect(sql).toMatch(/reseller_id is null/i);
    expect(sql).toMatch(/o\.status = 'active'/i);
  });

  it("getOrganizationUsage filters reseller_id is null", async () => {
    const query = vi.fn(async () => ({ rows: [], rowCount: 0 }));
    const repo = createPostgresPlatformBillingRepository(makePool(query));

    await repo.getOrganizationUsage("org_1");

    const sql = String(query.mock.calls[0]?.[0] ?? "");
    expect(sql).toMatch(/reseller_id is null/i);
  });

  it("listOrganizationBillingSnapshots filters reseller_id is null", async () => {
    const query = vi.fn(async () => ({ rows: [], rowCount: 0 }));
    const repo = createPostgresPlatformBillingRepository(makePool(query));

    await repo.listOrganizationBillingSnapshots();

    const sql = String(query.mock.calls[0]?.[0] ?? "");
    expect(sql).toMatch(/reseller_id is null/i);
  });

  it("listInvoices overdue path filters reseller_id is null", async () => {
    const query = vi.fn(async () => ({ rows: [], rowCount: 0 }));
    const repo = createPostgresPlatformBillingRepository(makePool(query));

    await repo.listInvoices({ overdueOnly: true });

    const sql = String(query.mock.calls[0]?.[0] ?? "");
    expect(sql).toMatch(/o\.reseller_id is null/i);
    expect(sql).toMatch(/due_at < now\(\)/i);
  });

  it("createInvoiceIfAbsent rejects reseller orgs", async () => {
    const txQuery = vi.fn(async (sql: string) => {
      if (/^\s*begin/i.test(sql) || /^\s*rollback/i.test(sql)) {
        return { rows: [], rowCount: 0 };
      }
      if (/select reseller_id/i.test(sql)) {
        return { rows: [{ reseller_id: "reseller_nhood_synthetic" }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });
    const poolClient = {
      query: txQuery,
      release: vi.fn()
    };
    const pool = {
      query: vi.fn(),
      connect: vi.fn(async () => poolClient)
    } as unknown as Pool;

    const repo = createPostgresPlatformBillingRepository(pool);

    await expect(
      repo.createInvoiceIfAbsent({
        id: "psi_1",
        organizationId: "org_reseller",
        period: "2026-12",
        propertyCount: 1,
        unitCount: 2,
        pricePerUnitAmount: 10,
        amountDue: 20,
        currencyCode: "USD",
        dueAtIso: "2026-12-31T00:00:00.000Z"
      })
    ).rejects.toThrow("RESELLER_ORG_EXCLUDED_FROM_SAAS_BILLING");
  });
});
