import { describe, expect, it, vi } from "vitest";
import { createPostgresExchangeRateRepository } from "./postgres-exchange-rate.repository";

describe("postgres exchange rate repository", () => {
  it("appends a normalized rate row", async () => {
    const query = vi.fn().mockResolvedValue({
      rows: [
        {
          id: "er_1",
          organization_id: "org_1",
          base_currency: "USD",
          quote_currency: "CDF",
          rate: "2800.000000",
          effective_date: "2026-04-01",
          created_by_user_id: "user_1",
          created_at: "2026-04-01T12:00:00.000Z"
        }
      ]
    });

    const repo = createPostgresExchangeRateRepository({ query });
    const rate = await repo.append({
      organizationId: "org_1",
      baseCurrency: "usd",
      quoteCurrency: "cdf",
      rate: "2800",
      effectiveDate: "2026-04-01",
      createdByUserId: "user_1",
      id: "er_1"
    });

    expect(rate.baseCurrency).toBe("USD");
    expect(rate.quoteCurrency).toBe("CDF");
    expect(rate.rate).toBe("2800.000000");
    expect(query).toHaveBeenCalledTimes(1);
  });

  it("lists applicable rates for either pair orientation", async () => {
    const query = vi.fn().mockResolvedValue({
      rows: [
        {
          id: "er_2",
          organization_id: "org_1",
          base_currency: "USD",
          quote_currency: "CDF",
          rate: "2810",
          effective_date: "2026-04-01",
          created_by_user_id: null,
          created_at: "2026-04-01T18:00:00.000Z"
        }
      ]
    });

    const repo = createPostgresExchangeRateRepository({ query });
    const rates = await repo.listApplicable({
      organizationId: "org_1",
      fromCurrency: "CDF",
      toCurrency: "USD",
      asOfDate: "2026-04-05"
    });

    expect(rates).toHaveLength(1);
    expect(rates[0]?.id).toBe("er_2");
    const sql = String(query.mock.calls[0]?.[0]);
    expect(sql).toMatch(/base_currency = \$3 and quote_currency = \$4/i);
  });

  it("rejects identical currencies on append", async () => {
    const repo = createPostgresExchangeRateRepository({
      query: vi.fn()
    });
    await expect(
      repo.append({
        organizationId: "org_1",
        baseCurrency: "USD",
        quoteCurrency: "USD",
        rate: "1",
        effectiveDate: "2026-04-01"
      })
    ).rejects.toThrow("EXCHANGE_RATE_CURRENCIES_MUST_DIFFER");
  });
});
