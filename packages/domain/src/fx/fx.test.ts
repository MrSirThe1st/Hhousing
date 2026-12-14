import { describe, expect, it } from "vitest";
import { convert, resolveConvertMode } from "./convert";
import { DecimalError } from "./decimal";
import { decideFxGainLoss, shouldPostFxGainLossInV1Allocate } from "./fx-gain-loss";
import { normalizeRate, roundMoney } from "./round-money";
import { selectDefaultRate } from "./select-default-rate";
import type { ExchangeRateQuotation } from "./types";

function rate(
  partial: Partial<ExchangeRateQuotation> &
    Pick<ExchangeRateQuotation, "id" | "baseCurrency" | "quoteCurrency" | "rate" | "effectiveDate">
): ExchangeRateQuotation {
  return {
    organizationId: "org_1",
    createdAtIso: "2026-01-01T00:00:00.000Z",
    ...partial
  };
}

describe("roundMoney", () => {
  it("rounds half-up to 2 decimals", () => {
    expect(roundMoney("1.225", "USD")).toBe("1.23");
    expect(roundMoney("1.224", "USD")).toBe("1.22");
    expect(roundMoney("10.005", "CDF")).toBe("10.01");
  });
});

describe("normalizeRate", () => {
  it("pads rates to 6 decimals", () => {
    expect(normalizeRate("2800")).toBe("2800.000000");
    expect(normalizeRate("2800.5")).toBe("2800.500000");
  });

  it("rejects non-positive rates", () => {
    expect(() => normalizeRate("0")).toThrow(DecimalError);
    expect(() => normalizeRate("-1")).toThrow(DecimalError);
  });
});

describe("resolveConvertMode / inverted-rate prevention", () => {
  it("multiplies base→quote and divides quote→base", () => {
    expect(resolveConvertMode("USD", "CDF", "USD", "CDF")).toBe("multiply");
    expect(resolveConvertMode("CDF", "USD", "USD", "CDF")).toBe("divide");
  });

  it("rejects mismatched pairs instead of inverting the stored rate", () => {
    expect(() => resolveConvertMode("EUR", "CDF", "USD", "CDF")).toThrow(
      /without inverting/
    );
    expect(() => resolveConvertMode("USD", "EUR", "USD", "CDF")).toThrow(
      /without inverting/
    );
  });
});

describe("convert", () => {
  const usdCdf = { baseCurrency: "USD", quoteCurrency: "CDF", rate: "2800" };

  it("converts USD→CDF by multiplying (1 USD = 2800 CDF)", () => {
    const result = convert({
      amount: "10.00",
      amountCurrency: "USD",
      targetCurrency: "CDF",
      quotation: usdCdf
    });
    expect(result.mode).toBe("multiply");
    expect(result.converted.amount).toBe("28000.00");
    expect(result.converted.currencyCode).toBe("CDF");
    expect(result.appliedRate).toBe("2800.000000");
  });

  it("converts CDF→USD by dividing (not inverting the book rate)", () => {
    const result = convert({
      amount: "14000.00",
      amountCurrency: "CDF",
      targetCurrency: "USD",
      quotation: usdCdf
    });
    expect(result.mode).toBe("divide");
    expect(result.converted.amount).toBe("5.00");
    expect(result.converted.currencyCode).toBe("USD");
    expect(result.appliedRate).toBe("2800.000000");
  });

  it("rounds half-up on divide remainder", () => {
    // 100 CDF / 2800 = 0.035714... → 0.04 USD
    const result = convert({
      amount: "100.00",
      amountCurrency: "CDF",
      targetCurrency: "USD",
      quotation: usdCdf
    });
    expect(result.converted.amount).toBe("0.04");
  });

  it("refuses silent inversion when quotation orientation is wrong", () => {
    expect(() =>
      convert({
        amount: "100.00",
        amountCurrency: "EUR",
        targetCurrency: "USD",
        quotation: usdCdf
      })
    ).toThrow(/without inverting/);
  });
});

describe("selectDefaultRate", () => {
  const rates: ExchangeRateQuotation[] = [
    rate({
      id: "er_old",
      baseCurrency: "USD",
      quoteCurrency: "CDF",
      rate: "2700",
      effectiveDate: "2026-01-01",
      createdAtIso: "2026-01-01T10:00:00.000Z"
    }),
    rate({
      id: "er_day",
      baseCurrency: "USD",
      quoteCurrency: "CDF",
      rate: "2800",
      effectiveDate: "2026-02-01",
      createdAtIso: "2026-02-01T08:00:00.000Z"
    }),
    rate({
      id: "er_day_later",
      baseCurrency: "USD",
      quoteCurrency: "CDF",
      rate: "2810",
      effectiveDate: "2026-02-01",
      createdAtIso: "2026-02-01T18:00:00.000Z"
    }),
    rate({
      id: "er_future",
      baseCurrency: "USD",
      quoteCurrency: "CDF",
      rate: "2900",
      effectiveDate: "2026-03-01",
      createdAtIso: "2026-03-01T00:00:00.000Z"
    })
  ];

  it("picks latest effective_date <= asOfDate, then latest created_at", () => {
    const selected = selectDefaultRate(rates, "CDF", "USD", "2026-02-15");
    expect(selected?.id).toBe("er_day_later");
    expect(selected?.rate).toBe("2810");
  });

  it("ignores future-dated rates", () => {
    const selected = selectDefaultRate(rates, "USD", "CDF", "2026-01-15");
    expect(selected?.id).toBe("er_old");
  });

  it("returns null when no applicable rate", () => {
    expect(selectDefaultRate(rates, "EUR", "USD", "2026-02-15")).toBeNull();
    expect(selectDefaultRate([], "CDF", "USD", "2026-02-15")).toBeNull();
  });
});

describe("decideFxGainLoss (v1 reserved)", () => {
  it("skips ordinary conversion without carrying amount", () => {
    const decision = decideFxGainLoss({
      carryingConvertedAmount: null,
      settlementConvertedAmount: "5.00",
      invoiceCurrency: "USD"
    });
    expect(decision.shouldPost).toBe(false);
    expect(decision.trigger).toBe("none");
    expect(shouldPostFxGainLossInV1Allocate()).toBe(false);
  });

  it("documents WOULD-fire when settlement disagrees with carrying", () => {
    const decision = decideFxGainLoss({
      carryingConvertedAmount: "5.00",
      settlementConvertedAmount: "5.25",
      invoiceCurrency: "USD"
    });
    expect(decision.shouldPost).toBe(true);
    expect(decision.trigger).toBe("settlement_disagrees_with_carrying_conversion");
    expect(decision.differenceInInvoiceCurrency).toBe("0.25");
  });

  it("skips when settlement matches carrying", () => {
    const decision = decideFxGainLoss({
      carryingConvertedAmount: "5.00",
      settlementConvertedAmount: "5.00",
      invoiceCurrency: "USD"
    });
    expect(decision.shouldPost).toBe(false);
  });
});
