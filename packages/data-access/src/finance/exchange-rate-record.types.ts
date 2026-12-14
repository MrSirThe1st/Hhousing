import type { ExchangeRateQuotation } from "@hhousing/domain";

export interface AppendExchangeRateRecordInput {
  organizationId: string;
  baseCurrency: string;
  quoteCurrency: string;
  /** Positive decimal string (up to 6 fractional digits). */
  rate: string;
  /** YYYY-MM-DD */
  effectiveDate: string;
  createdByUserId?: string | null;
  /** Optional caller-supplied id; otherwise generated. */
  id?: string;
}

export interface ListApplicableExchangeRatesInput {
  organizationId: string;
  fromCurrency: string;
  toCurrency: string;
  /** Inclusive upper bound on effective_date (typically paid_date). */
  asOfDate: string;
}

export interface ExchangeRateRepository {
  append(input: AppendExchangeRateRecordInput): Promise<ExchangeRateQuotation>;
  listApplicable(input: ListApplicableExchangeRatesInput): Promise<ExchangeRateQuotation[]>;
  /** Org-scoped get by id. */
  getById(id: string, organizationId: string): Promise<ExchangeRateQuotation | null>;
  /** Recent rate book rows for settings UI (newest first). */
  listByOrganization(
    organizationId: string,
    limit?: number
  ): Promise<ExchangeRateQuotation[]>;
}
