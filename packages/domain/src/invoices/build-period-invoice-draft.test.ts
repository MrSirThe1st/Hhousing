import { describe, expect, it } from "vitest";
import { buildPeriodInvoiceDraft } from "./build-period-invoice-draft";

describe("buildPeriodInvoiceDraft", () => {
  it("builds rent-only draft with clamped due day", () => {
    const draft = buildPeriodInvoiceDraft({
      monthlyRent: 1200,
      currencyCode: "usd",
      dueDay: 31,
      period: "2026-02"
    });

    expect(draft.dueDate).toBe("2026-02-28");
    expect(draft.currencyCode).toBe("USD");
    expect(draft.totalAmount).toBe(1200);
    expect(draft.lines).toHaveLength(1);
    expect(draft.lines[0]).toMatchObject({
      lineType: "rent",
      description: "Loyer 02/2026",
      amount: 1200,
      sourceLeaseChargeTemplateId: null,
      sortOrder: 0
    });
  });

  it("includes monthly templates and skips one_time", () => {
    const draft = buildPeriodInvoiceDraft({
      monthlyRent: 1000,
      currencyCode: "USD",
      dueDay: 5,
      period: "2026-04",
      chargeTemplates: [
        {
          id: "ct_fee",
          label: "Charges",
          chargeType: "fee",
          amount: 50,
          currencyCode: "USD",
          frequency: "monthly",
          startDate: "2026-01-01",
          endDate: null
        },
        {
          id: "ct_once",
          label: "Frais d'entrée",
          chargeType: "fee",
          amount: 200,
          currencyCode: "USD",
          frequency: "one_time",
          startDate: "2026-04-01",
          endDate: null
        }
      ]
    });

    expect(draft.lines.map((line) => line.sourceLeaseChargeTemplateId)).toEqual([
      null,
      "ct_fee"
    ]);
    expect(draft.totalAmount).toBe(1050);
  });

  it("applies quarterly templates only on aligned months", () => {
    const templates = [
      {
        id: "ct_q",
        label: "Assurance trimestrielle",
        chargeType: "other" as const,
        amount: 90,
        currencyCode: "USD",
        frequency: "quarterly" as const,
        startDate: "2026-01-15",
        endDate: null
      }
    ];

    const april = buildPeriodInvoiceDraft({
      monthlyRent: 800,
      currencyCode: "USD",
      dueDay: 1,
      period: "2026-04",
      chargeTemplates: templates
    });
    expect(april.lines).toHaveLength(2);
    expect(april.totalAmount).toBe(890);

    const may = buildPeriodInvoiceDraft({
      monthlyRent: 800,
      currencyCode: "USD",
      dueDay: 1,
      period: "2026-05",
      chargeTemplates: templates
    });
    expect(may.lines).toHaveLength(1);
    expect(may.totalAmount).toBe(800);
  });

  it("applies annual templates on anniversary month only", () => {
    const templates = [
      {
        id: "ct_y",
        label: "Taxe annuelle",
        chargeType: "fee" as const,
        amount: 120,
        currencyCode: "USD",
        frequency: "annually" as const,
        startDate: "2025-03-01",
        endDate: null
      }
    ];

    const march = buildPeriodInvoiceDraft({
      monthlyRent: 500,
      currencyCode: "USD",
      dueDay: 10,
      period: "2026-03",
      chargeTemplates: templates
    });
    expect(march.totalAmount).toBe(620);

    const april = buildPeriodInvoiceDraft({
      monthlyRent: 500,
      currencyCode: "USD",
      dueDay: 10,
      period: "2026-04",
      chargeTemplates: templates
    });
    expect(april.totalAmount).toBe(500);
  });

  it("skips templates outside active window or mismatched currency", () => {
    const draft = buildPeriodInvoiceDraft({
      monthlyRent: 700,
      currencyCode: "USD",
      dueDay: 1,
      period: "2026-06",
      chargeTemplates: [
        {
          id: "ct_ended",
          label: "Ended",
          chargeType: "fee",
          amount: 10,
          currencyCode: "USD",
          frequency: "monthly",
          startDate: "2026-01-01",
          endDate: "2026-05-31"
        },
        {
          id: "ct_cdf",
          label: "CDF fee",
          chargeType: "fee",
          amount: 10,
          currencyCode: "CDF",
          frequency: "monthly",
          startDate: "2026-01-01",
          endDate: null
        }
      ]
    });

    expect(draft.lines).toHaveLength(1);
    expect(draft.totalAmount).toBe(700);
  });

  it("rejects invalid period", () => {
    expect(() =>
      buildPeriodInvoiceDraft({
        monthlyRent: 100,
        currencyCode: "USD",
        dueDay: 1,
        period: "2026-13"
      })
    ).toThrow("INVALID_PERIOD");
  });
});
