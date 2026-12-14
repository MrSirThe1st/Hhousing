import type { ApiResult } from "../api-result.types";
import type {
  AppendExchangeRateInput,
  ListApplicableExchangeRatesInput,
  ListExchangeRatesFilter
} from "./exchange-rate.types";

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function asNonEmptyText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

function asIsoDate(value: unknown): string | null {
  const text = asNonEmptyText(value);
  if (text === null) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  return text;
}

function asCurrencyCode(value: unknown): string | null {
  const text = asNonEmptyText(value);
  if (text === null) return null;
  const code = text.toUpperCase();
  if (code.length < 3 || code.length > 8) return null;
  return code;
}

function asPositiveRate(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return String(value);
  }
  const text = asNonEmptyText(value);
  if (text === null) return null;
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  if (Number(text) <= 0) return null;
  return text;
}

export function parseAppendExchangeRateInput(
  input: unknown,
  sessionOrganizationId: string
): ApiResult<AppendExchangeRateInput> {
  if (!isObject(input)) {
    return { success: false, code: "VALIDATION_ERROR", error: "Body must be an object" };
  }

  const baseCurrency = asCurrencyCode(input.baseCurrency);
  const quoteCurrency = asCurrencyCode(input.quoteCurrency);
  const rate = asPositiveRate(input.rate);
  const effectiveDate = asIsoDate(input.effectiveDate);

  if (baseCurrency === null || quoteCurrency === null) {
    return {
      success: false,
      code: "VALIDATION_ERROR",
      error: "baseCurrency and quoteCurrency are required (3–8 chars)"
    };
  }
  if (baseCurrency === quoteCurrency) {
    return {
      success: false,
      code: "VALIDATION_ERROR",
      error: "baseCurrency and quoteCurrency must differ"
    };
  }
  if (rate === null) {
    return { success: false, code: "VALIDATION_ERROR", error: "rate must be a positive decimal" };
  }
  if (effectiveDate === null) {
    return { success: false, code: "VALIDATION_ERROR", error: "effectiveDate must be YYYY-MM-DD" };
  }

  return {
    success: true,
    data: {
      organizationId: sessionOrganizationId,
      baseCurrency,
      quoteCurrency,
      rate,
      effectiveDate
    }
  };
}

export function parseListExchangeRatesFilter(
  query: Record<string, string | string[] | undefined>,
  sessionOrganizationId: string
): ApiResult<ListExchangeRatesFilter> {
  const fromCurrency = asCurrencyCode(
    typeof query.fromCurrency === "string" ? query.fromCurrency : undefined
  );
  const toCurrency = asCurrencyCode(
    typeof query.toCurrency === "string" ? query.toCurrency : undefined
  );
  const asOfDate = asIsoDate(
    typeof query.asOfDate === "string" ? query.asOfDate : undefined
  );

  return {
    success: true,
    data: {
      organizationId: sessionOrganizationId,
      fromCurrency: fromCurrency ?? undefined,
      toCurrency: toCurrency ?? undefined,
      asOfDate: asOfDate ?? undefined
    }
  };
}

export function parseListApplicableExchangeRatesInput(
  query: Record<string, string | string[] | undefined>,
  sessionOrganizationId: string
): ApiResult<ListApplicableExchangeRatesInput> {
  const fromCurrency = asCurrencyCode(
    typeof query.fromCurrency === "string" ? query.fromCurrency : undefined
  );
  const toCurrency = asCurrencyCode(
    typeof query.toCurrency === "string" ? query.toCurrency : undefined
  );
  const asOfDate = asIsoDate(
    typeof query.asOfDate === "string" ? query.asOfDate : undefined
  );

  if (fromCurrency === null || toCurrency === null || asOfDate === null) {
    return {
      success: false,
      code: "VALIDATION_ERROR",
      error: "fromCurrency, toCurrency, and asOfDate are required"
    };
  }

  return {
    success: true,
    data: {
      organizationId: sessionOrganizationId,
      fromCurrency,
      toCurrency,
      asOfDate
    }
  };
}
