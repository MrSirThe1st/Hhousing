import { describe, expect, it, vi } from "vitest";
import { createPostgresTenantLeaseRepository } from "./postgres-tenant-lease.repository";

describe("amendLeaseEconomics repository", () => {
  it("inserts term and updates lease monthly rent to latest by effective_date", async () => {
    const queries: Array<{ text: string; values?: readonly unknown[] }> = [];
    const client = {
      query: vi.fn(async (text: string, values?: readonly unknown[]) => {
        queries.push({ text, values });
        if (/from leases/i.test(text) && /limit 1/i.test(text)) {
          return {
            rows: [
              {
                id: "lease_1",
                organization_id: "org_1",
                unit_id: "unit_1",
                tenant_id: "ten_1",
                start_date: "2026-01-01",
                end_date: null,
                monthly_rent_amount: "1000",
                currency_code: "USD",
                term_type: "month_to_month",
                fixed_term_months: null,
                auto_renew_to_monthly: true,
                payment_frequency: "monthly",
                payment_start_date: "2026-01-01",
                due_day_of_month: 5,
                deposit_amount: "1000",
                move_in_mode: "standard",
                deposit_settled_externally: false,
                deposit_settled_note: null,
                status: "active",
                signed_at: null,
                signing_method: null,
                activated_at: null,
                created_at: "2026-01-01T00:00:00.000Z"
              }
            ]
          };
        }
        if (/insert into lease_economic_terms/i.test(text)) {
          return {
            rows: [
              {
                id: "let_1",
                organization_id: "org_1",
                lease_id: "lease_1",
                effective_date: "2026-05-01",
                monthly_rent_amount: "1500",
                currency_code: "USD",
                created_by_user_id: "user_1",
                created_at: "2026-04-01T00:00:00.000Z",
                note: "raise"
              }
            ]
          };
        }
        if (/order by effective_date desc/i.test(text) && /select monthly_rent_amount/i.test(text)) {
          return { rows: [{ monthly_rent_amount: "1500" }] };
        }
        if (/update leases/i.test(text) && /monthly_rent_amount/i.test(text)) {
          return {
            rows: [
              {
                id: "lease_1",
                organization_id: "org_1",
                unit_id: "unit_1",
                tenant_id: "ten_1",
                start_date: "2026-01-01",
                end_date: null,
                monthly_rent_amount: "1500",
                currency_code: "USD",
                term_type: "month_to_month",
                fixed_term_months: null,
                auto_renew_to_monthly: true,
                payment_frequency: "monthly",
                payment_start_date: "2026-01-01",
                due_day_of_month: 5,
                deposit_amount: "1000",
                move_in_mode: "standard",
                deposit_settled_externally: false,
                deposit_settled_note: null,
                status: "active",
                signed_at: null,
                signing_method: null,
                activated_at: null,
                created_at: "2026-01-01T00:00:00.000Z"
              }
            ]
          };
        }
        return { rows: [] };
      })
    };

    const repo = createPostgresTenantLeaseRepository(client as never);
    const result = await repo.amendLeaseEconomics({
      id: "let_1",
      organizationId: "org_1",
      leaseId: "lease_1",
      effectiveDate: "2026-05-01",
      monthlyRentAmount: 1500,
      note: "raise",
      createdByUserId: "user_1"
    });

    expect(result.term.monthlyRentAmount).toBe(1500);
    expect(result.lease.monthlyRentAmount).toBe(1500);
    expect(queries.some((q) => /insert into lease_economic_terms/i.test(q.text))).toBe(true);
    expect(
      queries.some(
        (q) => /update leases/i.test(q.text) && q.values?.[0] === "1500"
      )
    ).toBe(true);
  });

  it("throws SCHEMA_NOT_READY when lease_economic_terms is missing", async () => {
    const client = {
      query: vi.fn(async () => {
        throw new Error('relation "lease_economic_terms" does not exist');
      })
    };
    const repo = createPostgresTenantLeaseRepository(client as never);
    await expect(
      repo.listLeaseEconomicTerms("lease_1", "org_1")
    ).rejects.toThrow("LEASE_ECONOMIC_TERMS_SCHEMA_NOT_READY");
  });
});
