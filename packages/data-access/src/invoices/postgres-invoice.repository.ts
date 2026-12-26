import { Pool, type PoolClient, type QueryResultRow } from "pg";
import { getSharedPool } from "../pg-pool";
import type { ListInvoicesFilter } from "@hhousing/api-contracts";
import {
  convert,
  invoiceChargeSourceId,
  invoiceChargeSourceIdPrefix,
  isRateApplicable,
  mapInvoiceLineTypeToLedgerCategory,
  selectDefaultRate,
  shouldPostFxGainLossInV1Allocate,
  type ArrearsAgingInvoiceInput,
  type ExchangeRateQuotation,
  type Invoice,
  type InvoicePaymentApplication,
  type LeaseCreditBalance,
  type PeriodInvoiceLineType
} from "@hhousing/domain";
import { readDatabaseEnv, type DatabaseEnvSource } from "../database/database-env";
import { createPostgresFinanceLedgerRepository } from "../finance/postgres-finance-ledger.repository";
import { createPostgresExchangeRateRepository } from "../finance/postgres-exchange-rate.repository";
import type {
  AllocatePaymentFxSettlement,
  InvoiceDetailRecord,
  InvoiceRepository,
  IssueInvoiceInput,
  IssueInvoiceOutput,
  LegacyPeriodChargeLink,
  PaymentAllocationStatus,
  ReversePaymentApplicationOutput,
  SyncInvoiceForPaidPaymentInput,
  SyncInvoiceForPaidPaymentOutput
} from "./invoice-record.types";

interface InvoiceRow extends QueryResultRow {
  id: string;
  organization_id: string;
  lease_id: string;
  tenant_id: string;
  property_id: string;
  unit_id: string;
  invoice_year: number;
  invoice_sequence: number;
  invoice_number: string;
  invoice_type: "monthly" | "one_time";
  period: string | null;
  issue_date: string | Date;
  due_date: string | Date;
  currency_code: string;
  total_amount: string | number;
  amount_paid: string | number;
  status: "issued" | "partial" | "paid" | "void";
  paid_at: string | Date | null;
  email_status: "not_sent" | "queued" | "sent" | "failed";
  email_sent_count: number;
  last_emailed_at: string | Date | null;
  last_email_error: string | null;
  void_reason: string | null;
  voided_at: string | Date | null;
  source_payment_id: string | null;
  ledger_charge_event_id?: number | string | null;
  legacy_charge_linked?: boolean | null;
  created_at: string | Date;
}

interface InvoicePaymentApplicationRow extends QueryResultRow {
  id: string;
  organization_id: string;
  invoice_id: string;
  payment_id: string;
  applied_amount: string | number;
  applied_at: string | Date;
  created_at: string | Date;
  original_amount?: string | number | null;
  original_currency_code?: string | null;
  applied_rate?: string | number | null;
  exchange_rate_id?: string | null;
  converted_amount?: string | number | null;
  rate_selected_by_user_id?: string | null;
  rate_selected_at?: string | Date | null;
}

interface LeaseCreditBalanceRow extends QueryResultRow {
  id: string;
  organization_id: string;
  lease_id: string;
  currency_code: string;
  credit_amount: string | number;
  updated_at: string | Date;
}

export interface InvoiceQueryExecutor {
  query<Row extends QueryResultRow>(
    text: string,
    values?: readonly unknown[]
  ): Promise<{ rows: Row[]; rowCount?: number | null }>;
}

export interface InvoiceQueryable extends InvoiceQueryExecutor {
  connect?: () => Promise<PoolClient>;
}


function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

function toIsoDate(value: Date | string): string {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  return value.slice(0, 10);
}

function toNumber(value: string | number): number {
  return typeof value === "number" ? value : Number(value);
}

function mapInvoice(row: InvoiceRow): Invoice {
  const invoice: Invoice = {
    id: row.id,
    organizationId: row.organization_id,
    leaseId: row.lease_id,
    tenantId: row.tenant_id,
    propertyId: row.property_id,
    unitId: row.unit_id,
    invoiceYear: row.invoice_year,
    invoiceSequence: row.invoice_sequence,
    invoiceNumber: row.invoice_number,
    invoiceType: row.invoice_type,
    period: row.period,
    issueDate: toIsoDate(row.issue_date),
    dueDate: toIsoDate(row.due_date),
    currencyCode: row.currency_code,
    totalAmount: toNumber(row.total_amount),
    amountPaid: toNumber(row.amount_paid),
    status: row.status,
    paidAt: row.paid_at ? toIsoDate(row.paid_at) : null,
    emailStatus: row.email_status,
    emailSentCount: row.email_sent_count,
    lastEmailedAtIso: row.last_emailed_at ? toIso(row.last_emailed_at) : null,
    lastEmailError: row.last_email_error,
    voidReason: row.void_reason,
    voidedAtIso: row.voided_at ? toIso(row.voided_at) : null,
    sourcePaymentId: row.source_payment_id,
    createdAtIso: toIso(row.created_at)
  };

  if ("ledger_charge_event_id" in row) {
    invoice.ledgerChargeEventId =
      row.ledger_charge_event_id === null || row.ledger_charge_event_id === undefined
        ? null
        : Number(row.ledger_charge_event_id);
  }
  if ("legacy_charge_linked" in row) {
    invoice.legacyChargeLinked = Boolean(row.legacy_charge_linked);
  }

  return invoice;
}

/**
 * Finds a posted Phase 2 payment-sourced charge for the same lease+period obligation.
 * Prefers rent_charge, then earliest ledger_event_id.
 */
export async function findLegacyPeriodChargeOnClient(
  queryable: InvoiceQueryExecutor,
  organizationId: string,
  leaseId: string,
  period: string
): Promise<LegacyPeriodChargeLink | null> {
  const result = await queryable.query<{
    ledger_event_id: number | string;
    payment_id: string | null;
    amount: string | number;
    currency_code: string;
    category_code: string;
  }>(
    `select
       fle.ledger_event_id,
       fle.payment_id,
       fle.amount,
       fle.currency_code,
       fle.category_code
     from finance_ledger_entries fle
     join payments p
       on p.id = fle.payment_id
      and p.organization_id = fle.organization_id
     where fle.organization_id = $1
       and fle.lease_id = $2
       and fle.status = 'posted'
       and fle.entry_type = 'charge'
       and fle.source_type = 'payment'
       and (
         p.charge_period = $3
         or (
           p.charge_period is null
           and to_char(p.due_date, 'YYYY-MM') = $3
         )
       )
     order by
       case when fle.category_code = 'rent_charge' then 0 else 1 end,
       fle.ledger_event_id asc
     limit 1`,
    [organizationId, leaseId, period]
  );

  const row = result.rows[0];
  if (!row) {
    return null;
  }

  return {
    ledgerEventId: Number(row.ledger_event_id),
    paymentId: row.payment_id,
    amount: toNumber(row.amount),
    currencyCode: row.currency_code,
    categoryCode: row.category_code
  };
}

/**
 * NHO-30: true when a non-void issued/partial/paid invoice exists for lease+period.
 * Used to skip payment-create charge posts (invoice already owns the receivable).
 */
export async function hasIssuedInvoiceForPeriodOnClient(
  queryable: InvoiceQueryExecutor,
  organizationId: string,
  leaseId: string,
  period: string
): Promise<boolean> {
  const result = await queryable.query<{ id: string }>(
    `select id
     from invoices
     where organization_id = $1
       and lease_id = $2
       and period = $3
       and status <> 'void'
     limit 1`,
    [organizationId, leaseId, period]
  );
  return Boolean(result.rows[0]);
}

const APPLICATION_SELECT_COLUMNS = `
  id, organization_id, invoice_id, payment_id, applied_amount, applied_at, created_at,
  original_amount, original_currency_code, applied_rate, exchange_rate_id,
  converted_amount, rate_selected_by_user_id, rate_selected_at
`;

function mapApplication(row: InvoicePaymentApplicationRow): InvoicePaymentApplication {
  const application: InvoicePaymentApplication = {
    id: row.id,
    organizationId: row.organization_id,
    invoiceId: row.invoice_id,
    paymentId: row.payment_id,
    appliedAmount: toNumber(row.applied_amount),
    appliedAtIso: toIso(row.applied_at),
    createdAtIso: toIso(row.created_at)
  };

  if ("original_amount" in row) {
    application.originalAmount =
      row.original_amount === null || row.original_amount === undefined
        ? null
        : toNumber(row.original_amount);
  }
  if ("original_currency_code" in row) {
    application.originalCurrencyCode = row.original_currency_code ?? null;
  }
  if ("applied_rate" in row) {
    application.appliedRate =
      row.applied_rate === null || row.applied_rate === undefined
        ? null
        : toNumber(row.applied_rate);
  }
  if ("exchange_rate_id" in row) {
    application.exchangeRateId = row.exchange_rate_id ?? null;
  }
  if ("converted_amount" in row) {
    application.convertedAmount =
      row.converted_amount === null || row.converted_amount === undefined
        ? null
        : toNumber(row.converted_amount);
  }
  if ("rate_selected_by_user_id" in row) {
    application.rateSelectedByUserId = row.rate_selected_by_user_id ?? null;
  }
  if ("rate_selected_at" in row) {
    application.rateSelectedAtIso = row.rate_selected_at
      ? toIso(row.rate_selected_at)
      : null;
  }

  return application;
}

function moneyNumberToDecimalString(amount: number): string {
  // Avoid float drift for domain convert input — format to 2dp from cents.
  const cents = Math.round(amount * 100);
  const negative = cents < 0;
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  return `${negative ? "-" : ""}${whole}.${frac}`;
}

interface ResolvedFxAllocation {
  settlementAmount: number;
  fx: AllocatePaymentFxSettlement;
}

async function resolveFxForAllocation(
  tx: InvoiceQueryExecutor,
  input: SyncInvoiceForPaidPaymentInput,
  invoiceCurrency: string
): Promise<
  | { ok: true; resolved: ResolvedFxAllocation }
  | { ok: false; reason: "FX_RATE_REQUIRED" }
> {
  const rateRepo = createPostgresExchangeRateRepository(tx);
  let quotation: ExchangeRateQuotation | null = null;
  let rateExplicitlySelected = false;

  if (input.exchangeRateId) {
    quotation = await rateRepo.getById(input.exchangeRateId, input.organizationId);
    if (
      !quotation ||
      !isRateApplicable(
        quotation,
        input.currencyCode,
        invoiceCurrency,
        input.paidDate
      )
    ) {
      return { ok: false, reason: "FX_RATE_REQUIRED" };
    }
    rateExplicitlySelected = true;
  } else {
    const applicable = await rateRepo.listApplicable({
      organizationId: input.organizationId,
      fromCurrency: input.currencyCode,
      toCurrency: invoiceCurrency,
      asOfDate: input.paidDate
    });
    quotation = selectDefaultRate(
      applicable,
      input.currencyCode,
      invoiceCurrency,
      input.paidDate
    );
    if (!quotation) {
      return { ok: false, reason: "FX_RATE_REQUIRED" };
    }
  }

  const converted = convert({
    amount: moneyNumberToDecimalString(input.amount),
    amountCurrency: input.currencyCode,
    targetCurrency: invoiceCurrency,
    quotation: {
      baseCurrency: quotation.baseCurrency,
      quoteCurrency: quotation.quoteCurrency,
      rate: quotation.rate
    }
  });

  // v1: ordinary conversion is not fx_gain/loss (no carrying conversion).
  void shouldPostFxGainLossInV1Allocate();

  const convertedAmount = toNumber(converted.converted.amount);
  const appliedRate = toNumber(converted.appliedRate);

  return {
    ok: true,
    resolved: {
      settlementAmount: convertedAmount,
      fx: {
        exchangeRateId: quotation.id,
        originalAmount: input.amount,
        originalCurrencyCode: input.currencyCode,
        appliedRate,
        convertedAmount,
        settlementCurrencyCode: invoiceCurrency,
        rateExplicitlySelected
      }
    }
  };
}

function mapCredit(row: LeaseCreditBalanceRow): LeaseCreditBalance {
  return {
    id: row.id,
    organizationId: row.organization_id,
    leaseId: row.lease_id,
    currencyCode: row.currency_code,
    creditAmount: toNumber(row.credit_amount),
    updatedAtIso: toIso(row.updated_at)
  };
}

function getYearFromIsoDate(dateValue: string): number {
  return Number(dateValue.slice(0, 4));
}

function buildInvoiceNumber(year: number, sequence: number): string {
  return `INV-${year}-${String(sequence).padStart(6, "0")}`;
}

function invoiceStatusAfterPaid(amountPaid: number, totalAmount: number): "issued" | "partial" | "paid" {
  if (amountPaid >= totalAmount) {
    return "paid";
  }
  if (amountPaid > 0) {
    return "partial";
  }
  return "issued";
}

/**
 * NHO-32: consume available lease credit up to maxAmount (same currency).
 * Used by allocate / syncInvoiceForPaidPayment before applying a payment.
 */
export async function consumeLeaseCreditOnClient(
  queryable: InvoiceQueryExecutor,
  organizationId: string,
  leaseId: string,
  currencyCode: string,
  maxAmount: number
): Promise<number> {
  if (!(maxAmount > 0)) {
    return 0;
  }

  const locked = await queryable.query<LeaseCreditBalanceRow>(
    `select id, organization_id, lease_id, currency_code, credit_amount, updated_at
     from lease_credit_balances
     where organization_id = $1
       and lease_id = $2
       and currency_code = $3
     for update`,
    [organizationId, leaseId, currencyCode]
  );

  const available = locked.rows[0] ? toNumber(locked.rows[0].credit_amount) : 0;
  const consume = Math.min(available, maxAmount);
  if (!(consume > 0)) {
    return 0;
  }

  await queryable.query(
    `update lease_credit_balances
     set credit_amount = credit_amount - $4,
         updated_at = now()
     where organization_id = $1
       and lease_id = $2
       and currency_code = $3`,
    [organizationId, leaseId, currencyCode, consume]
  );

  return consume;
}

async function increaseLeaseCreditOnClient(
  queryable: InvoiceQueryExecutor,
  organizationId: string,
  leaseId: string,
  currencyCode: string,
  amount: number
): Promise<void> {
  if (!(amount > 0)) {
    return;
  }
  await queryable.query(
    `insert into lease_credit_balances (
       id, organization_id, lease_id, currency_code, credit_amount, updated_at
     ) values (
       'crd_' || replace(gen_random_uuid()::text, '-', ''),
       $1, $2, $3, $4, now()
     )
     on conflict (organization_id, lease_id, currency_code)
     do update set
       credit_amount = lease_credit_balances.credit_amount + excluded.credit_amount,
       updated_at = now()`,
    [organizationId, leaseId, currencyCode, amount]
  );
}

async function reduceLeaseCreditOnClient(
  queryable: InvoiceQueryExecutor,
  organizationId: string,
  leaseId: string,
  currencyCode: string,
  maxAmount: number
): Promise<number> {
  return consumeLeaseCreditOnClient(
    queryable,
    organizationId,
    leaseId,
    currencyCode,
    maxAmount
  );
}

async function voidPostedLedgerEntrySafe(
  ledger: ReturnType<typeof createPostgresFinanceLedgerRepository>,
  organizationId: string,
  ledgerEventId: number,
  reasonCode: string,
  reasonText: string
): Promise<void> {
  try {
    await ledger.voidEntry({
      organizationId,
      ledgerEventId,
      reasonCode,
      reasonText
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === "LEDGER_ENTRY_NOT_FOUND_OR_NOT_POSTED") {
      return;
    }
    throw error;
  }
}

const INVOICE_SELECT_COLUMNS = `
  id, organization_id, lease_id, tenant_id, property_id, unit_id,
  invoice_year, invoice_sequence, invoice_number, invoice_type, period,
  issue_date, due_date, currency_code, total_amount, amount_paid,
  status, paid_at, email_status, email_sent_count, last_emailed_at,
  last_email_error, void_reason, voided_at, source_payment_id, created_at
`;

/** Assumes prepared migration 0073 columns when present. */
const INVOICE_SELECT_COLUMNS_WITH_LEDGER = `
  id, organization_id, lease_id, tenant_id, property_id, unit_id,
  invoice_year, invoice_sequence, invoice_number, invoice_type, period,
  issue_date, due_date, currency_code, total_amount, amount_paid,
  status, paid_at, email_status, email_sent_count, last_emailed_at,
  last_email_error, void_reason, voided_at, source_payment_id,
  ledger_charge_event_id, legacy_charge_linked, created_at
`;

/** Status when an invoice_payment_applications row exists (0079 semantics). */
function allocationStatusAfterApplication(
  paymentAmount: number,
  appliedAmount: number
): PaymentAllocationStatus {
  if (appliedAmount >= paymentAmount) {
    return "fully_applied";
  }
  return "partially_applied";
}

/** Cached probe for prepared migration 0079 (allocation_status). */
let paymentsAllocationStatusColumnPromise: Promise<boolean> | null = null;

/** Test-only: clear 0079 column probe cache between mock suites. */
export function resetPaymentsAllocationStatusColumnCacheForTests(): void {
  paymentsAllocationStatusColumnPromise = null;
}

async function paymentsHasAllocationStatusColumn(
  queryable: InvoiceQueryExecutor
): Promise<boolean> {
  if (!paymentsAllocationStatusColumnPromise) {
    const loading = (async (): Promise<boolean> => {
      const result = await queryable.query<{ column_name: string }>(
        `select column_name
         from information_schema.columns
         where table_schema = current_schema()
           and table_name = 'payments'
           and column_name = 'allocation_status'
         limit 1`
      );
      return result.rows.length > 0;
    })();

    paymentsAllocationStatusColumnPromise = loading.catch((error: unknown) => {
      paymentsAllocationStatusColumnPromise = null;
      throw error;
    });
  }

  return paymentsAllocationStatusColumnPromise;
}

async function markPaymentAllocationStatus(
  tx: InvoiceQueryExecutor,
  organizationId: string,
  paymentId: string,
  status: PaymentAllocationStatus
): Promise<void> {
  const hasColumn = await paymentsHasAllocationStatusColumn(tx);
  if (!hasColumn) {
    return;
  }
  await tx.query(
    `update payments
     set allocation_status = $3
     where id = $1 and organization_id = $2`,
    [paymentId, organizationId, status]
  );
}

function withTransaction<T>(
  client: InvoiceQueryable,
  callback: (tx: PoolClient) => Promise<T>
): Promise<T> {
  if (!client.connect) {
    throw new Error("Invoice repository requires a transactional client");
  }

  return client.connect().then(async (tx) => {
    try {
      await tx.query("begin");
      const result = await callback(tx);
      await tx.query("commit");
      return result;
    } catch (error) {
      await tx.query("rollback");
      throw error;
    } finally {
      tx.release();
    }
  });
}

/**
 * When `client` is already a PoolClient inside an outer finance TX (has
 * `release`), run the callback directly — never nest BEGIN. When `client` is
 * a Pool, open a TX via connect().
 */
function runInTransaction<T>(
  client: InvoiceQueryable,
  callback: (tx: InvoiceQueryExecutor) => Promise<T>
): Promise<T> {
  const release = (client as { release?: unknown }).release;
  if (typeof release === "function") {
    return callback(client);
  }
  return withTransaction(client, (tx) => callback(tx));
}

/**
 * NHO-31/33: allocate on an existing queryable/TX (no nested BEGIN).
 * Cross-currency requires rate book (0074); settlement amounts are in invoice currency.
 */
export async function allocatePaymentToInvoiceOnClient(
  tx: InvoiceQueryExecutor,
  input: SyncInvoiceForPaidPaymentInput
): Promise<SyncInvoiceForPaidPaymentOutput> {
  const existingApplicationResult = await tx.query<InvoicePaymentApplicationRow>(
    `select ${APPLICATION_SELECT_COLUMNS}
     from invoice_payment_applications
     where organization_id = $1 and payment_id = $2
     limit 1`,
    [input.organizationId, input.paymentId]
  );

  if (existingApplicationResult.rows[0]) {
    const existingInvoiceResult = await tx.query<InvoiceRow>(
      `select ${INVOICE_SELECT_COLUMNS}
       from invoices
       where id = $1 and organization_id = $2
       limit 1`,
      [existingApplicationResult.rows[0].invoice_id, input.organizationId]
    );

    if (!existingInvoiceResult.rows[0]) {
      throw new Error("INVOICE_NOT_FOUND_FOR_APPLICATION");
    }

    const priorApplied = toNumber(existingApplicationResult.rows[0].applied_amount);
    const priorOriginal =
      existingApplicationResult.rows[0].original_amount !== null &&
      existingApplicationResult.rows[0].original_amount !== undefined
        ? toNumber(existingApplicationResult.rows[0].original_amount)
        : input.amount;
    return {
      unmatched: false,
      invoice: mapInvoice(existingInvoiceResult.rows[0]),
      appliedAmount: 0,
      creditCreatedAmount: 0,
      creditConsumedAmount: 0,
      allocationStatus: allocationStatusAfterApplication(priorOriginal, priorApplied),
      fx: null
    };
  }

  let invoiceRow: InvoiceRow | null = null;

  if (input.invoiceId) {
    const byIdResult = await tx.query<InvoiceRow>(
      `select ${INVOICE_SELECT_COLUMNS}
       from invoices
       where id = $1
         and organization_id = $2
         and status <> 'void'
       limit 1
       for update`,
      [input.invoiceId, input.organizationId]
    );
    invoiceRow = byIdResult.rows[0] ?? null;
  } else if (input.period) {
    const byPeriodResult = await tx.query<InvoiceRow>(
      `select ${INVOICE_SELECT_COLUMNS}
       from invoices
       where organization_id = $1
         and lease_id = $2
         and period = $3
         and status <> 'void'
       limit 1
       for update`,
      [input.organizationId, input.leaseId, input.period]
    );
    invoiceRow = byPeriodResult.rows[0] ?? null;
  } else {
    const bySourceResult = await tx.query<InvoiceRow>(
      `select ${INVOICE_SELECT_COLUMNS}
       from invoices
       where organization_id = $1
         and source_payment_id = $2
         and status <> 'void'
       limit 1
       for update`,
      [input.organizationId, input.paymentId]
    );
    invoiceRow = bySourceResult.rows[0] ?? null;
  }

  if (!invoiceRow) {
    await markPaymentAllocationStatus(
      tx,
      input.organizationId,
      input.paymentId,
      "unapplied"
    );
    return {
      unmatched: true,
      invoice: null,
      appliedAmount: 0,
      creditCreatedAmount: 0,
      creditConsumedAmount: 0,
      allocationStatus: "unapplied",
      reason: "INVOICE_NOT_ISSUED"
    };
  }

  let settlementAmount = input.amount;
  let settlementCurrency = input.currencyCode;
  let fxSettlement: AllocatePaymentFxSettlement | null = null;

  if (invoiceRow.currency_code !== input.currencyCode) {
    const fxResult = await resolveFxForAllocation(
      tx,
      input,
      invoiceRow.currency_code
    );
    if (!fxResult.ok) {
      await markPaymentAllocationStatus(
        tx,
        input.organizationId,
        input.paymentId,
        "unapplied"
      );
      return {
        unmatched: true,
        invoice: null,
        appliedAmount: 0,
        creditCreatedAmount: 0,
        creditConsumedAmount: 0,
        allocationStatus: "unapplied",
        reason: fxResult.reason
      };
    }
    settlementAmount = fxResult.resolved.settlementAmount;
    settlementCurrency = invoiceRow.currency_code;
    fxSettlement = fxResult.resolved.fx;
  }

  const invoiceTotal = toNumber(invoiceRow.total_amount);
  let invoicePaid = toNumber(invoiceRow.amount_paid);
  let remaining = Math.max(0, invoiceTotal - invoicePaid);

  // NHO-32: consume available lease credit before applying the payment (invoice currency).
  const creditConsumedAmount = await consumeLeaseCreditOnClient(
    tx,
    input.organizationId,
    input.leaseId,
    settlementCurrency,
    remaining
  );
  if (creditConsumedAmount > 0) {
    invoicePaid = Math.min(invoiceTotal, invoicePaid + creditConsumedAmount);
    remaining = Math.max(0, invoiceTotal - invoicePaid);
    const creditStatus = invoiceStatusAfterPaid(invoicePaid, invoiceTotal);
    const afterCreditResult = await tx.query<InvoiceRow>(
      `update invoices
       set amount_paid = $3,
           status = $4,
           paid_at = case when $4 = 'paid' and paid_at is null then $5 else paid_at end
       where id = $1 and organization_id = $2
       returning ${INVOICE_SELECT_COLUMNS}`,
      [invoiceRow.id, input.organizationId, invoicePaid, creditStatus, input.paidDate]
    );
    invoiceRow = afterCreditResult.rows[0] ?? invoiceRow;
  }

  const appliedAmount = Math.min(settlementAmount, remaining);
  const creditCreatedAmount = Math.max(0, settlementAmount - appliedAmount);
  const allocationStatus = allocationStatusAfterApplication(
    settlementAmount,
    appliedAmount
  );

  if (appliedAmount > 0) {
    const newAmountPaid = Math.min(invoiceTotal, invoicePaid + appliedAmount);
    const nextStatus = invoiceStatusAfterPaid(newAmountPaid, invoiceTotal);

    const updatedInvoiceResult = await tx.query<InvoiceRow>(
      `update invoices
       set amount_paid = $3,
           status = $4,
           paid_at = case when $4 = 'paid' and paid_at is null then $5 else paid_at end
       where id = $1 and organization_id = $2
       returning ${INVOICE_SELECT_COLUMNS}`,
      [invoiceRow.id, input.organizationId, newAmountPaid, nextStatus, input.paidDate]
    );

    invoiceRow = updatedInvoiceResult.rows[0] ?? invoiceRow;
  }

  if (fxSettlement) {
    const rateSelectedByUserId = fxSettlement.rateExplicitlySelected
      ? (input.rateSelectedByUserId ?? null)
      : null;
    await tx.query(
      `insert into invoice_payment_applications (
         id, organization_id, invoice_id, payment_id, applied_amount,
         original_amount, original_currency_code, applied_rate, exchange_rate_id,
         converted_amount, rate_selected_by_user_id, rate_selected_at
       ) values (
         'iap_' || replace(gen_random_uuid()::text, '-', ''),
         $1, $2, $3, $4,
         $5, $6, $7, $8,
         $9, $10, case when $10 is not null then now() else null end
       )`,
      [
        input.organizationId,
        invoiceRow.id,
        input.paymentId,
        appliedAmount,
        fxSettlement.originalAmount,
        fxSettlement.originalCurrencyCode,
        fxSettlement.appliedRate,
        fxSettlement.exchangeRateId,
        fxSettlement.convertedAmount,
        rateSelectedByUserId
      ]
    );
  } else {
    await tx.query(
      `insert into invoice_payment_applications (
         id, organization_id, invoice_id, payment_id, applied_amount
       ) values (
         'iap_' || replace(gen_random_uuid()::text, '-', ''),
         $1, $2, $3, $4
       )`,
      [input.organizationId, invoiceRow.id, input.paymentId, appliedAmount]
    );
  }

  if (creditCreatedAmount > 0) {
    await increaseLeaseCreditOnClient(
      tx,
      input.organizationId,
      input.leaseId,
      settlementCurrency,
      creditCreatedAmount
    );
  }

  await markPaymentAllocationStatus(
    tx,
    input.organizationId,
    input.paymentId,
    allocationStatus
  );

  return {
    unmatched: false,
    invoice: mapInvoice(invoiceRow),
    appliedAmount,
    creditCreatedAmount,
    creditConsumedAmount,
    allocationStatus,
    fx: fxSettlement
  };
}

/** NHO-32: reverse payment→invoice application on an existing queryable/TX. */
export async function reversePaymentApplicationOnClient(
  tx: InvoiceQueryExecutor,
  paymentId: string,
  organizationId: string
): Promise<ReversePaymentApplicationOutput> {
  const applicationResult = await tx.query<InvoicePaymentApplicationRow>(
    `select ${APPLICATION_SELECT_COLUMNS}
     from invoice_payment_applications
     where organization_id = $1 and payment_id = $2
     for update`,
    [organizationId, paymentId]
  );

  const application = applicationResult.rows[0];
  if (application) {
    const invoiceResult = await tx.query<InvoiceRow>(
      `select ${INVOICE_SELECT_COLUMNS}
       from invoices
       where id = $1 and organization_id = $2
       for update`,
      [application.invoice_id, organizationId]
    );
    const invoiceRow = invoiceResult.rows[0];
    if (!invoiceRow) {
      throw new Error("INVOICE_NOT_FOUND_FOR_APPLICATION");
    }

    // Prefer immutable FX converted_amount (invoice currency) when present.
    const reversedAmount =
      application.converted_amount !== null &&
      application.converted_amount !== undefined
        ? toNumber(application.converted_amount)
        : toNumber(application.applied_amount);
    await tx.query(
      `delete from invoice_payment_applications
       where id = $1 and organization_id = $2`,
      [application.id, organizationId]
    );

    if (invoiceRow.status === "void") {
      const creditReducedAmount = await reduceLeaseCreditOnClient(
        tx,
        organizationId,
        invoiceRow.lease_id,
        invoiceRow.currency_code,
        reversedAmount
      );
      return {
        invoice: mapInvoice(invoiceRow),
        reversedAmount,
        creditReducedAmount
      };
    }

    const nextPaid = Math.max(0, toNumber(invoiceRow.amount_paid) - reversedAmount);
    const nextStatus = invoiceStatusAfterPaid(
      nextPaid,
      toNumber(invoiceRow.total_amount)
    );

    const updatedResult = await tx.query<InvoiceRow>(
      `update invoices
       set amount_paid = $3,
           status = $4,
           paid_at = case when $4 = 'paid' then paid_at else null end
       where id = $1 and organization_id = $2
       returning ${INVOICE_SELECT_COLUMNS}`,
      [invoiceRow.id, organizationId, nextPaid, nextStatus]
    );

    return {
      invoice: updatedResult.rows[0]
        ? mapInvoice(updatedResult.rows[0])
        : mapInvoice(invoiceRow),
      reversedAmount,
      creditReducedAmount: 0
    };
  }

  // No application row: only claw lease credit when this payment was previously
  // applied (voidInvoice deletes applications and restores amount_paid to credit).
  // Unmatched / unapplied receipts must not reduce unrelated lease credit (NHO-32).
  const hasAllocationStatus = await paymentsHasAllocationStatusColumn(tx);
  const paymentResult = hasAllocationStatus
    ? await tx.query<{
        lease_id: string;
        currency_code: string;
        amount: string | number;
        allocation_status: string | null;
      }>(
        `select lease_id, currency_code, amount, allocation_status
         from payments
         where id = $1 and organization_id = $2
         limit 1`,
        [paymentId, organizationId]
      )
    : await tx.query<{
        lease_id: string;
        currency_code: string;
        amount: string | number;
        allocation_status: string | null;
      }>(
        `select lease_id, currency_code, amount, null::text as allocation_status
         from payments
         where id = $1 and organization_id = $2
         limit 1`,
        [paymentId, organizationId]
      );

  const paymentRow = paymentResult.rows[0];
  if (!paymentRow) {
    return { invoice: null, reversedAmount: 0, creditReducedAmount: 0 };
  }

  if (hasAllocationStatus) {
    const status = paymentRow.allocation_status;
    if (status !== "fully_applied" && status !== "partially_applied") {
      return { invoice: null, reversedAmount: 0, creditReducedAmount: 0 };
    }
  }

  const creditReducedAmount = await reduceLeaseCreditOnClient(
    tx,
    organizationId,
    paymentRow.lease_id,
    paymentRow.currency_code,
    toNumber(paymentRow.amount)
  );

  return {
    invoice: null,
    reversedAmount: 0,
    creditReducedAmount
  };
}

export function createPostgresInvoiceRepository(client: InvoiceQueryable): InvoiceRepository {
  const repository: InvoiceRepository = {
    async listInvoices(filter: ListInvoicesFilter): Promise<Invoice[]> {
      const conditions: string[] = ["organization_id = $1"];
      const values: unknown[] = [filter.organizationId];
      let index = 2;

      if (filter.leaseId !== undefined) {
        conditions.push(`lease_id = $${index}`);
        values.push(filter.leaseId);
        index += 1;
      }

      if (filter.status !== undefined) {
        conditions.push(`status = $${index}`);
        values.push(filter.status);
        index += 1;
      }

      if (filter.emailStatus !== undefined) {
        conditions.push(`email_status = $${index}`);
        values.push(filter.emailStatus);
        index += 1;
      }

      if (filter.year !== undefined) {
        conditions.push(`invoice_year = $${index}`);
        values.push(filter.year);
        index += 1;
      }

      const result = await client.query<InvoiceRow>(
        `select
           id, organization_id, lease_id, tenant_id, property_id, unit_id,
           invoice_year, invoice_sequence, invoice_number, invoice_type, period,
           issue_date, due_date, currency_code, total_amount, amount_paid,
           status, paid_at, email_status, email_sent_count, last_emailed_at,
           last_email_error, void_reason, voided_at, source_payment_id, created_at
         from invoices
         where ${conditions.join(" and ")}
         order by issue_date desc, invoice_sequence desc`,
        values
      );

      return result.rows.map(mapInvoice);
    },

    async listOpenInvoiceArrears(
      organizationId: string,
      options?: { leaseIds?: readonly string[] | null }
    ): Promise<ArrearsAgingInvoiceInput[]> {
      const values: unknown[] = [organizationId];
      let leaseClause = "";
      if (options?.leaseIds && options.leaseIds.length > 0) {
        leaseClause = " and lease_id = any($2::text[])";
        values.push([...options.leaseIds]);
      } else if (options?.leaseIds && options.leaseIds.length === 0) {
        return [];
      }

      const result = await client.query<{
        due_date: string | Date;
        remaining_amount: string | number;
        currency_code: string;
      }>(
        `select
           due_date,
           (total_amount - amount_paid) as remaining_amount,
           currency_code
         from invoices
         where organization_id = $1
           and status in ('issued', 'partial')
           and (total_amount - amount_paid) > 0
           ${leaseClause}
         order by due_date asc`,
        values
      );

      return result.rows.map((row) => ({
        dueDate: toIsoDate(row.due_date),
        remainingAmount: toNumber(row.remaining_amount),
        currencyCode: row.currency_code
      }));
    },

    async listLeaseCreditBalances(organizationId: string): Promise<LeaseCreditBalance[]> {
      const result = await client.query<LeaseCreditBalanceRow>(
        `select id, organization_id, lease_id, currency_code, credit_amount, updated_at
         from lease_credit_balances
         where organization_id = $1
         order by updated_at desc`,
        [organizationId]
      );

      return result.rows.map(mapCredit);
    },

    async getInvoiceById(invoiceId: string, organizationId: string): Promise<Invoice | null> {
      const result = await client.query<InvoiceRow>(
        `select
           id, organization_id, lease_id, tenant_id, property_id, unit_id,
           invoice_year, invoice_sequence, invoice_number, invoice_type, period,
           issue_date, due_date, currency_code, total_amount, amount_paid,
           status, paid_at, email_status, email_sent_count, last_emailed_at,
           last_email_error, void_reason, voided_at, source_payment_id, created_at
         from invoices
         where id = $1 and organization_id = $2
         limit 1`,
        [invoiceId, organizationId]
      );

      return result.rows[0] ? mapInvoice(result.rows[0]) : null;
    },

    async listInvoicePaymentApplications(organizationId: string): Promise<InvoicePaymentApplication[]> {
      const result = await client.query<InvoicePaymentApplicationRow>(
        `select ${APPLICATION_SELECT_COLUMNS}
         from invoice_payment_applications
         where organization_id = $1
         order by applied_at desc, created_at desc`,
        [organizationId]
      );
      return result.rows.map(mapApplication);
    },

    async getInvoicePaymentApplicationByPaymentId(
      paymentId: string,
      organizationId: string
    ): Promise<InvoicePaymentApplication | null> {
      const result = await client.query<InvoicePaymentApplicationRow>(
        `select ${APPLICATION_SELECT_COLUMNS}
         from invoice_payment_applications
         where organization_id = $1 and payment_id = $2
         limit 1`,
        [organizationId, paymentId]
      );
      return result.rows[0] ? mapApplication(result.rows[0]) : null;
    },

    async getInvoiceDetail(invoiceId: string, organizationId: string): Promise<InvoiceDetailRecord | null> {
      const invoice = await this.getInvoiceById(invoiceId, organizationId);
      if (!invoice) {
        return null;
      }

      const [applicationsResult, creditResult] = await Promise.all([
        client.query<InvoicePaymentApplicationRow>(
          `select ${APPLICATION_SELECT_COLUMNS}
           from invoice_payment_applications
           where invoice_id = $1 and organization_id = $2
           order by created_at asc`,
          [invoiceId, organizationId]
        ),
        client.query<LeaseCreditBalanceRow>(
          `select id, organization_id, lease_id, currency_code, credit_amount, updated_at
           from lease_credit_balances
           where lease_id = $1 and organization_id = $2 and currency_code = $3
           limit 1`,
          [invoice.leaseId, organizationId, invoice.currencyCode]
        )
      ]);

      return {
        invoice,
        applications: applicationsResult.rows.map(mapApplication),
        creditBalance: creditResult.rows[0] ? mapCredit(creditResult.rows[0]) : null
      };
    },

    async voidInvoice(
      invoiceId: string,
      organizationId: string,
      reason: string
    ): Promise<{ invoice: Invoice; creditAdjustedAmount: number } | null> {
      return withTransaction(client, async (tx) => {
        // 0073 columns assumed when present (ledger_charge_event_id / legacy_charge_linked).
        const invoiceResult = await tx.query<InvoiceRow>(
          `select ${INVOICE_SELECT_COLUMNS_WITH_LEDGER}
           from invoices
           where id = $1 and organization_id = $2
           for update`,
          [invoiceId, organizationId]
        );

        const invoiceRow = invoiceResult.rows[0];
        if (!invoiceRow) {
          return null;
        }

        if (invoiceRow.status === "void") {
          return {
            invoice: mapInvoice(invoiceRow),
            creditAdjustedAmount: 0
          };
        }

        const applicationsResult = await tx.query<InvoicePaymentApplicationRow>(
          `select ${APPLICATION_SELECT_COLUMNS}
           from invoice_payment_applications
           where invoice_id = $1 and organization_id = $2
           for update`,
          [invoiceId, organizationId]
        );
        const applications = applicationsResult.rows;
        const appliedPaymentIds = applications.map((row) => row.payment_id);

        // Retain application rows (incl. FX snapshots) as immutable settlement
        // history so cancel/reverse can restore invoice-currency balances.
        // Invoice amount_paid is zeroed below; applications remain for audit/FX reverse.

        // amount_paid may include prior credit consumption; restoring it to lease
        // credit correctly reverses both payment applications and consumed credits.
        const creditAdjustedAmount = toNumber(invoiceRow.amount_paid);
        await increaseLeaseCreditOnClient(
          tx,
          organizationId,
          invoiceRow.lease_id,
          invoiceRow.currency_code,
          creditAdjustedAmount
        );

        const updatedResult = await tx.query<InvoiceRow>(
          `update invoices
           set status = 'void',
               void_reason = $3,
               voided_at = now(),
               amount_paid = 0,
               paid_at = null,
               email_status = 'not_sent',
               last_email_error = null
           where id = $1 and organization_id = $2
           returning ${INVOICE_SELECT_COLUMNS_WITH_LEDGER}`,
          [invoiceId, organizationId, reason]
        );

        if (!updatedResult.rows[0]) {
          return null;
        }

        const ledger = createPostgresFinanceLedgerRepository(tx);
        const reasonText = `Void invoice ${invoiceId}: ${reason}`;
        const legacyChargeLinked = Boolean(invoiceRow.legacy_charge_linked);
        const linkedChargeEventId =
          invoiceRow.ledger_charge_event_id === null ||
          invoiceRow.ledger_charge_event_id === undefined
            ? null
            : Number(invoiceRow.ledger_charge_event_id);

        // Invoice-owned charge: void via voidEntry. Legacy-linked payment charges
        // are voided with the applied payment settlement loop below.
        if (!legacyChargeLinked && linkedChargeEventId !== null) {
          await voidPostedLedgerEntrySafe(
            ledger,
            organizationId,
            linkedChargeEventId,
            "invoice_void",
            reasonText
          );
        }

        const invoiceSourceEntries = await ledger.findBySourcePrefix(
          organizationId,
          "invoice",
          invoiceChargeSourceIdPrefix(invoiceId)
        );
        for (const entry of invoiceSourceEntries) {
          if (entry.status !== "posted") {
            continue;
          }
          await voidPostedLedgerEntrySafe(
            ledger,
            organizationId,
            entry.ledgerEventId,
            "invoice_void",
            reasonText
          );
        }

        // Settlement (and any payment-sourced charge) posts for applied payments.
        for (const paymentId of appliedPaymentIds) {
          const paymentEntries = await ledger.findPostedByPaymentId(
            organizationId,
            paymentId
          );
          for (const entry of paymentEntries) {
            await voidPostedLedgerEntrySafe(
              ledger,
              organizationId,
              entry.ledgerEventId,
              "invoice_void",
              `Void invoice ${invoiceId} settlement for payment ${paymentId}`
            );
          }
        }

        return {
          invoice: mapInvoice(updatedResult.rows[0]),
          creditAdjustedAmount
        };
      });
    },

    async reversePaymentApplication(
      paymentId: string,
      organizationId: string
    ): Promise<ReversePaymentApplicationOutput> {
      return runInTransaction(client, (tx) =>
        reversePaymentApplicationOnClient(tx, paymentId, organizationId)
      );
    },

    /**
     * NHO-31/33: allocate paid receipt to an issued invoice. Never invents an
     * invoice with total_amount = payment.amount. Unmatched receipts stay paid
     * with allocation_status unapplied (when 0079 is present). Cross-currency
     * uses org rate book (0074); posts settlement amount in invoice currency.
     */
    async allocatePaymentToInvoice(
      input: SyncInvoiceForPaidPaymentInput
    ): Promise<SyncInvoiceForPaidPaymentOutput> {
      return runInTransaction(client, (tx) =>
        allocatePaymentToInvoiceOnClient(tx, input)
      );
    },

    async syncInvoiceForPaidPayment(
      input: SyncInvoiceForPaidPaymentInput
    ): Promise<SyncInvoiceForPaidPaymentOutput> {
      return repository.allocatePaymentToInvoice(input);
    },

    async findLegacyPeriodCharge(
      organizationId: string,
      leaseId: string,
      period: string
    ): Promise<LegacyPeriodChargeLink | null> {
      return findLegacyPeriodChargeOnClient(client, organizationId, leaseId, period);
    },

    /**
     * NHO-30: issue period invoice + line items + ledger charge (or legacy link).
     * Depends on prepared migration 0073 — do not deploy until Marc applies 0073+.
     */
    async issueInvoice(input: IssueInvoiceInput): Promise<IssueInvoiceOutput> {
      return runInTransaction(client, async (tx) => {
        const existingResult = await tx.query<InvoiceRow>(
          `select
             id, organization_id, lease_id, tenant_id, property_id, unit_id,
             invoice_year, invoice_sequence, invoice_number, invoice_type, period,
             issue_date, due_date, currency_code, total_amount, amount_paid,
             status, paid_at, email_status, email_sent_count, last_emailed_at,
             last_email_error, void_reason, voided_at, source_payment_id,
             ledger_charge_event_id, legacy_charge_linked, created_at
           from invoices
           where organization_id = $1
             and lease_id = $2
             and period = $3
             and status <> 'void'
           limit 1`,
          [input.organizationId, input.leaseId, input.period]
        );

        if (existingResult.rows[0]) {
          throw new Error("INVOICE_ALREADY_ISSUED_FOR_PERIOD");
        }

        const leaseScopeResult = await tx.query<{
          tenant_id: string;
          unit_id: string;
          property_id: string;
        }>(
          `select l.tenant_id, l.unit_id, u.property_id
           from leases l
           join units u on u.id = l.unit_id
           where l.id = $1 and l.organization_id = $2
           limit 1`,
          [input.leaseId, input.organizationId]
        );
        const leaseScope = leaseScopeResult.rows[0];
        if (!leaseScope) {
          throw new Error("LEASE_NOT_FOUND");
        }

        const invoiceYear = getYearFromIsoDate(input.issueDate);
        await tx.query(
          `select pg_advisory_xact_lock(hashtext($1 || ':' || $2::text))`,
          [input.organizationId, invoiceYear]
        );
        // Serialize issue vs payment-create/recurring charge for same lease+period.
        await tx.query(
          `select pg_advisory_xact_lock(hashtext($1))`,
          [
            `invchg:${input.organizationId}:${input.leaseId}:${input.period}`
          ]
        );

        const sequenceResult = await tx.query<{ next_sequence: number }>(
          `select coalesce(max(invoice_sequence), 0) + 1 as next_sequence
           from invoices
           where organization_id = $1 and invoice_year = $2`,
          [input.organizationId, invoiceYear]
        );
        const invoiceSequence = sequenceResult.rows[0]?.next_sequence ?? 1;
        const invoiceNumber = buildInvoiceNumber(invoiceYear, invoiceSequence);

        const createdInvoiceResult = await tx.query<InvoiceRow>(
          `insert into invoices (
             id, organization_id, lease_id, tenant_id, property_id, unit_id,
             invoice_year, invoice_sequence, invoice_number,
             invoice_type, period, issue_date, due_date,
             currency_code, total_amount, amount_paid, status,
             source_payment_id, email_status,
             ledger_charge_event_id, legacy_charge_linked
           ) values (
             'inv_' || replace(gen_random_uuid()::text, '-', ''),
             $1, $2, $3, $4, $5,
             $6, $7, $8,
             'monthly', $9, $10::date, $11::date,
             $12, $13, 0, 'issued',
             null, 'not_sent',
             null, false
           )
           returning
             id, organization_id, lease_id, tenant_id, property_id, unit_id,
             invoice_year, invoice_sequence, invoice_number, invoice_type, period,
             issue_date, due_date, currency_code, total_amount, amount_paid,
             status, paid_at, email_status, email_sent_count, last_emailed_at,
             last_email_error, void_reason, voided_at, source_payment_id,
             ledger_charge_event_id, legacy_charge_linked, created_at`,
          [
            input.organizationId,
            input.leaseId,
            leaseScope.tenant_id,
            leaseScope.property_id,
            leaseScope.unit_id,
            invoiceYear,
            invoiceSequence,
            invoiceNumber,
            input.period,
            input.issueDate,
            input.dueDate,
            input.currencyCode,
            input.totalAmount
          ]
        );

        const invoiceRow = createdInvoiceResult.rows[0];
        if (!invoiceRow) {
          throw new Error("INVOICE_CREATE_FAILED");
        }

        for (const line of input.lines) {
          await tx.query(
            `insert into invoice_line_items (
               id, organization_id, invoice_id, line_type, description,
               amount, currency_code, source_lease_charge_template_id, sort_order
             ) values (
               'ili_' || replace(gen_random_uuid()::text, '-', ''),
               $1, $2, $3, $4,
               $5, $6, $7, $8
             )`,
            [
              input.organizationId,
              invoiceRow.id,
              line.lineType,
              line.description,
              line.amount,
              line.currencyCode,
              line.sourceLeaseChargeTemplateId,
              line.sortOrder
            ]
          );
        }

        const legacyCharge = await findLegacyPeriodChargeOnClient(
          tx,
          input.organizationId,
          input.leaseId,
          input.period
        );

        let ledgerChargeEventId: number | null = null;
        let legacyChargeLinked = false;

        if (legacyCharge) {
          ledgerChargeEventId = legacyCharge.ledgerEventId;
          legacyChargeLinked = true;
        } else {
          const ledger = createPostgresFinanceLedgerRepository(tx);
          let primaryEventId: number | null = null;
          for (const line of input.lines) {
            const categoryCode = mapInvoiceLineTypeToLedgerCategory(
              line.lineType as PeriodInvoiceLineType
            );
            if (!categoryCode || !(line.amount > 0)) {
              continue;
            }
            const posted = await ledger.postEntry({
              publicId: input.createLedgerPublicId(),
              organizationId: input.organizationId,
              leaseId: input.leaseId,
              tenantId: leaseScope.tenant_id,
              paymentId: null,
              sourceType: "invoice",
              sourceId: invoiceChargeSourceId(
                invoiceRow.id,
                line.lineType as PeriodInvoiceLineType,
                line.sortOrder
              ),
              entryType: "charge",
              categoryCode,
              accountCode: "tenant_receivable",
              direction: "debit",
              amount: line.amount,
              currencyCode: line.currencyCode,
              effectiveDate: input.dueDate,
              reasonText: `Invoice ${invoiceNumber} ${input.period}: ${line.description}`,
              createdByUserId: input.createdByUserId ?? null
            });
            if (
              categoryCode === "rent_charge" ||
              categoryCode === "prorated_rent_charge"
            ) {
              primaryEventId = posted.ledgerEventId;
            } else if (primaryEventId === null) {
              primaryEventId = posted.ledgerEventId;
            }
          }
          ledgerChargeEventId = primaryEventId;
        }

        if (ledgerChargeEventId !== null) {
          const linkedResult = await tx.query<InvoiceRow>(
            `update invoices
             set ledger_charge_event_id = $3,
                 legacy_charge_linked = $4
             where id = $1 and organization_id = $2
             returning
               id, organization_id, lease_id, tenant_id, property_id, unit_id,
               invoice_year, invoice_sequence, invoice_number, invoice_type, period,
               issue_date, due_date, currency_code, total_amount, amount_paid,
               status, paid_at, email_status, email_sent_count, last_emailed_at,
               last_email_error, void_reason, voided_at, source_payment_id,
               ledger_charge_event_id, legacy_charge_linked, created_at`,
            [
              invoiceRow.id,
              input.organizationId,
              ledgerChargeEventId,
              legacyChargeLinked
            ]
          );

          return {
            invoice: mapInvoice(linkedResult.rows[0] ?? invoiceRow),
            legacyChargeLinked,
            ledgerChargeEventId
          };
        }

        return {
          invoice: mapInvoice(invoiceRow),
          legacyChargeLinked: false,
          ledgerChargeEventId: null
        };
      });
    },

    async markInvoiceEmailSent(invoiceId: string, organizationId: string): Promise<void> {
      await client.query(
        `update invoices
         set email_status = 'sent',
             email_sent_count = email_sent_count + 1,
             last_emailed_at = now(),
             last_email_error = null
         where id = $1 and organization_id = $2`,
        [invoiceId, organizationId]
      );
    },

    async markInvoiceEmailFailed(invoiceId: string, organizationId: string, errorMessage: string): Promise<void> {
      await client.query(
        `update invoices
         set email_status = 'failed',
             last_email_error = $3
         where id = $1 and organization_id = $2`,
        [invoiceId, organizationId, errorMessage.slice(0, 1000)]
      );
    }
  };

  return repository;
}

export function createInvoiceRepositoryFromEnv(env: DatabaseEnvSource): InvoiceRepository {
  const envResult = readDatabaseEnv(env);
  if (!envResult.success) {
    throw new Error(envResult.error);
  }

  const pool = getSharedPool(envResult.data.connectionString);
  return createPostgresInvoiceRepository(pool);
}
