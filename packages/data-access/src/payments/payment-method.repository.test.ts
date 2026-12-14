import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetPaymentsPaymentMethodColumnProbeForTests,
  createPostgresPaymentRepository
} from "./postgres-payment.repository";

beforeEach(() => {
  __resetPaymentsPaymentMethodColumnProbeForTests();
});

describe("payment_method repository (NHO-36)", () => {
  it("writes payment_method when 0078 column is present", async () => {
    const client = {
      query: vi.fn(async (text: string) => {
        if (/information_schema\.columns/i.test(text)) {
          return { rows: [{ column_name: "payment_method" }], rowCount: 1 };
        }
        return {
          rows: [
            {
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
              billing_frequency: "one_time",
              source_lease_charge_template_id: null,
              is_initial_charge: false,
              charge_period: null,
              payment_method: "cash",
              created_at: "2026-04-01T00:00:00.000Z"
            }
          ],
          rowCount: 1
        };
      })
    };

    const repo = createPostgresPaymentRepository(client as never);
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
      billingFrequency: "one_time",
      sourceLeaseChargeTemplateId: null,
      isInitialCharge: false,
      paymentMethod: "cash"
    });

    expect(payment.paymentMethod).toBe("cash");
    const insertSql = String(client.query.mock.calls[1][0]);
    expect(insertSql).toContain("payment_method");
  });

  it("throws SCHEMA_NOT_READY when method set but column missing", async () => {
    const client = {
      query: vi.fn(async (text: string) => {
        if (/information_schema\.columns/i.test(text)) {
          return { rows: [], rowCount: 0 };
        }
        return { rows: [], rowCount: 0 };
      })
    };
    const repo = createPostgresPaymentRepository(client as never);
    await expect(
      repo.createPayment({
        id: "pay_1",
        organizationId: "org_1",
        leaseId: "lease_1",
        tenantId: "ten_1",
        amount: 100,
        currencyCode: "USD",
        dueDate: "2026-04-01",
        note: null,
        paymentKind: "rent",
        billingFrequency: "one_time",
        sourceLeaseChargeTemplateId: null,
        isInitialCharge: false,
        paymentMethod: "cash"
      })
    ).rejects.toThrow("PAYMENT_METHOD_SCHEMA_NOT_READY");
  });
});
