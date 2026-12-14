import type { ExchangeRateQuotation } from "@hhousing/domain";

export interface AppendExchangeRateInput {
  organizationId: string;
  baseCurrency: string;
  quoteCurrency: string;
  rate: string;
  effectiveDate: string;
  createdByUserId?: string | null;
}

export type AppendExchangeRateOutput = ExchangeRateQuotation;

export interface ListExchangeRatesFilter {
  organizationId: string;
  fromCurrency?: string;
  toCurrency?: string;
  asOfDate?: string;
  limit?: number;
}

export interface ListExchangeRatesOutput {
  rates: ExchangeRateQuotation[];
}

export interface ListApplicableExchangeRatesInput {
  organizationId: string;
  fromCurrency: string;
  toCurrency: string;
  asOfDate: string;
}

export interface ListApplicableExchangeRatesOutput {
  rates: ExchangeRateQuotation[];
  defaultRateId: string | null;
}
