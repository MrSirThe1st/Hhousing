/** Append-only org rate book quotation: 1 baseCurrency = rate quoteCurrency. */
export interface ExchangeRateQuotation {
  id: string;
  organizationId: string;
  baseCurrency: string;
  quoteCurrency: string;
  /** Positive decimal string, up to 6 fractional digits. */
  rate: string;
  /** ISO date YYYY-MM-DD. */
  effectiveDate: string;
  createdAtIso: string;
  createdByUserId?: string | null;
}

export interface AppendExchangeRateInput {
  organizationId: string;
  baseCurrency: string;
  quoteCurrency: string;
  rate: string;
  effectiveDate: string;
  createdByUserId?: string | null;
}

/** Money amount as decimal string + ISO currency code. */
export interface MoneyDecimal {
  amount: string;
  currencyCode: string;
}

export type FxConvertMode = "multiply" | "divide";

export interface FxConvertInput {
  amount: string;
  amountCurrency: string;
  targetCurrency: string;
  /** Rate book row: 1 base = rate quote. Must cover the currency pair without inversion. */
  quotation: Pick<ExchangeRateQuotation, "baseCurrency" | "quoteCurrency" | "rate">;
  /** Money precision for the target currency (USD/CDF default 2). */
  moneyScale?: number;
}

export interface FxConvertResult {
  original: MoneyDecimal;
  converted: MoneyDecimal;
  /** Rate applied as stored (never 1/rate). */
  appliedRate: string;
  mode: FxConvertMode;
}

/** Snapshot stored on invoice_payment_applications (0074). */
export interface FxApplicationSnapshot {
  originalAmount: string;
  originalCurrencyCode: string;
  appliedRate: string;
  exchangeRateId: string;
  convertedAmount: string;
  rateSelectedByUserId: string | null;
  rateSelectedAtIso: string | null;
}

/**
 * When FX gain/loss ledger adjustments WOULD post (0076 categories).
 * v1 ordinary conversion at the selected rate is NOT gain/loss.
 */
export type FxGainLossTrigger =
  | "none"
  | "settlement_disagrees_with_carrying_conversion";

export interface FxGainLossDecision {
  shouldPost: boolean;
  trigger: FxGainLossTrigger;
  /**
   * Positive → gain (credit receivable); negative → loss (debit receivable).
   * Null when shouldPost is false.
   */
  differenceInInvoiceCurrency: string | null;
  rationale: string;
}
