/**
 * Defense-in-depth scope checks for createPayment and createExpense.
 * Mocks the query client only — no database connection.
 */

import { beforeEach, describe, it, expect, vi } from "vitest";
import {
  __resetPaymentsPaymentMethodColumnProbeForTests,
  createPostgresPaymentRepository
} from "./payments/postgres-payment.repository";
import { createPostgresExpenseRepository } from "./expenses/postgres-expense.repository";
import type { PaymentQueryable } from "./payments/postgres-payment.repository";
import type { ExpenseQueryable } from "./expenses/postgres-expense.repository";

function makeQueryable(
  response: { rows: unknown[]; rowCount?: number } | Error
): PaymentQueryable & ExpenseQueryable {
  return {
    query: vi.fn(async (text: string) => {
      // 0078 probe — treat column as absent unless the test asserts method writes.
      if (/information_schema\.columns/i.test(text) && /payment_method/i.test(text)) {
        return { rows: [], rowCount: 0 };
      }
      if (response instanceof Error) {
        throw response;
      }
      return response;
    })
  };
}

beforeEach(() => {
  __resetPaymentsPaymentMethodColumnProbeForTests();
});

function makePaymentRow() {
  return {
    id: "pay_1",
    organization_id: "org_1",
    lease_id: "lease_1",
    tenant_id: "ten_1",
    amount: "100",
    currency_code: "USD",
    due_date: "2026-04-01",
    paid_date: null,
    status: "pending",
    note: null,
    payment_kind: "rent",
    billing_frequency: "monthly",
    source_lease_charge_template_id: null,
    is_initial_charge: false,
    charge_period: null,
    created_at: "2026-04-01T00:00:00.000Z"
  };
}

function makeExpenseRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "exp_1",
    organization_id: "org_1",
    property_id: "prop_1",
    unit_id: null,
    title: "Test",
    category: "maintenance",
    vendor_name: null,
    payee_name: null,
    amount: "50",
    currency_code: "USD",
    expense_date: "2026-04-01",
    note: null,
    created_at: "2026-04-01T00:00:00.000Z",
    ...overrides
  };
}

describe("createPayment — lease org scope", () => {
  it("returns mapped payment when insert selects from matching lease", async () => {
    const client = makeQueryable({ rows: [makePaymentRow()], rowCount: 1 });
    const repo = createPostgresPaymentRepository(client);

    const payment = await repo.createPayment({
      id: "pay_1",
      organizationId: "org_1",
      leaseId: "lease_1",
      tenantId: "ten_1",
      amount: 100,
      currencyCode: "USD",
      dueDate: "2026-04-01",
      note: null,
      paymentKind: "rent",
      billingFrequency: "monthly",
      sourceLeaseChargeTemplateId: null,
      isInitialCharge: false
    });

    expect(payment.id).toBe("pay_1");
    expect(payment.paymentMethod).toBeNull();
    expect(client.query).toHaveBeenCalledTimes(2); // 0078 column probe + insert
    const sql = String(client.query.mock.calls[1][0]);
    expect(sql).toContain("from leases l");
    expect(sql).toContain("l.organization_id = $2");
    expect(sql).toContain("l.tenant_id = $4");
  });

  it("throws LEASE_NOT_FOUND when no lease row matches", async () => {
    const client = makeQueryable({ rows: [], rowCount: 0 });
    const repo = createPostgresPaymentRepository(client);

    await expect(
      repo.createPayment({
        id: "pay_1",
        organizationId: "org_1",
        leaseId: "lease_other_org",
        tenantId: "ten_1",
        amount: 100,
        currencyCode: "USD",
        dueDate: "2026-04-01",
        note: null,
        paymentKind: "rent",
        billingFrequency: "monthly",
        sourceLeaseChargeTemplateId: null,
        isInitialCharge: false
      })
    ).rejects.toThrow("LEASE_NOT_FOUND");
  });
});

describe("createExpense — property/unit org scope", () => {
  it("inserts org-level expense when property and unit are null", async () => {
    const client = makeQueryable({
      rows: [makeExpenseRow({ property_id: null, unit_id: null })],
      rowCount: 1
    });
    const repo = createPostgresExpenseRepository(client);

    const expense = await repo.createExpense({
      id: "exp_1",
      organizationId: "org_1",
      propertyId: null,
      unitId: null,
      title: "General",
      category: "admin",
      vendorName: null,
      payeeName: null,
      amount: 25,
      currencyCode: "USD",
      expenseDate: "2026-04-01",
      note: null
    });

    expect(expense.propertyId).toBeNull();
    const sql = String(client.query.mock.calls[0][0]);
    expect(sql).toContain("from organizations o");
  });

  it("inserts property expense with scoped property join", async () => {
    const client = makeQueryable({ rows: [makeExpenseRow()], rowCount: 1 });
    const repo = createPostgresExpenseRepository(client);

    await repo.createExpense({
      id: "exp_1",
      organizationId: "org_1",
      propertyId: "prop_1",
      unitId: null,
      title: "Repair",
      category: "maintenance",
      vendorName: null,
      payeeName: null,
      amount: 50,
      currencyCode: "USD",
      expenseDate: "2026-04-01",
      note: null
    });

    const sql = String(client.query.mock.calls[0][0]);
    expect(sql).toContain("from properties p");
    expect(sql).toContain("p.organization_id = $2");
  });

  it("throws EXPENSE_SCOPE_NOT_FOUND when property scope does not match", async () => {
    const client = makeQueryable({ rows: [], rowCount: 0 });
    const repo = createPostgresExpenseRepository(client);

    await expect(
      repo.createExpense({
        id: "exp_1",
        organizationId: "org_1",
        propertyId: "prop_other",
        unitId: null,
        title: "Repair",
        category: "maintenance",
        vendorName: null,
        payeeName: null,
        amount: 50,
        currencyCode: "USD",
        expenseDate: "2026-04-01",
        note: null
      })
    ).rejects.toThrow("EXPENSE_SCOPE_NOT_FOUND");
  });

  it("rejects unit without property before querying", async () => {
    const client = makeQueryable({ rows: [makeExpenseRow()], rowCount: 1 });
    const repo = createPostgresExpenseRepository(client);

    await expect(
      repo.createExpense({
        id: "exp_1",
        organizationId: "org_1",
        propertyId: null,
        unitId: "unit_1",
        title: "Repair",
        category: "maintenance",
        vendorName: null,
        payeeName: null,
        amount: 50,
        currencyCode: "USD",
        expenseDate: "2026-04-01",
        note: null
      })
    ).rejects.toThrow("EXPENSE_SCOPE_NOT_FOUND");

    expect(client.query).not.toHaveBeenCalled();
  });
});