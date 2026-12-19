import { type PoolClient, type QueryResultRow } from "pg";
import type {
  DepositLiabilityBalance,
  LedgerAccountCode,
  LedgerCategoryCode,
  LedgerDirection,
  LedgerEntryStatus,
  LedgerEntryType,
  LeaseLedgerBalance,
  PaymentKind,
  PostedLedgerEntry,
  PostLedgerBatchInput,
  PostLedgerEntryInput
} from "@hhousing/domain";
import { getSharedPool } from "../pg-pool";
import { readDatabaseEnv, type DatabaseEnvSource } from "../database/database-env";
import type {
  FinanceLedgerRepository,
  LedgerAsOfFilters,
  LedgerExpensePageRow,
  LedgerCurrencyTotal,
  LedgerMonthlyAggregate,
  LedgerPeriodMovementTotals,
  LedgerPropertyAggregate,
  LedgerReportFilters,
  ListExpenseLedgerPageInput,
  ListExpenseLedgerPageResult,
  ListRevenueLedgerPageInput,
  ListRevenueLedgerPageResult,
  ReversePostedEntryInput,
  RevenueLedgerPageRow,
  SumCollectedRevenueResult,
  SumDepositLiabilityActivityResult,
  SumOperatingExpensesResult,
  VoidLedgerEntryInput
} from "./finance-ledger-record.types";

interface FinanceLedgerEntryRow extends QueryResultRow {
  ledger_event_id: string | number;
  public_id: string;
  organization_id: string;
  lease_id: string | null;
  tenant_id: string | null;
  payment_id: string | null;
  source_type: string | null;
  source_id: string | null;
  entry_type: LedgerEntryType;
  category_code: LedgerCategoryCode;
  account_code: LedgerAccountCode;
  direction: LedgerDirection;
  amount: string | number;
  currency_code: string;
  effective_date: string | Date;
  status: LedgerEntryStatus;
  reason_code: string | null;
  reason_text: string | null;
  created_by_user_id: string | null;
  created_at: Date | string;
}

interface BalanceRow extends QueryResultRow {
  balance: string | number | null;
  currency_code: string | null;
}

interface CurrencyAmountRow extends QueryResultRow {
  currency_code: string;
  amount: string | number;
  entry_count?: string | number;
}

const GENERAL_BUCKET = "Organisation générale";

export interface FinanceLedgerQueryable {
  query<Row extends QueryResultRow>(
    text: string,
    values?: readonly unknown[]
  ): Promise<{ rows: Row[]; rowCount?: number | null }>;
}

/** Optional connect() for pool-backed batch posts; PoolClient (no nested TX) is fine. */
type FinanceLedgerClient = FinanceLedgerQueryable & {
  connect?: () => Promise<PoolClient>;
};

const ENTRY_SELECT = `
  ledger_event_id, public_id, organization_id, lease_id, tenant_id, payment_id,
  source_type, source_id, entry_type, category_code, account_code, direction,
  amount, currency_code, effective_date, status, reason_code, reason_text,
  created_by_user_id, created_at
`;

function toNumber(value: string | number): number {
  return typeof value === "number" ? value : Number(value);
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

function toIsoDate(value: string | Date): string {
  return value instanceof Date ? value.toISOString().slice(0, 10) : value.slice(0, 10);
}

function mapEntry(row: FinanceLedgerEntryRow): PostedLedgerEntry {
  return {
    ledgerEventId: toNumber(row.ledger_event_id),
    publicId: row.public_id,
    organizationId: row.organization_id,
    leaseId: row.lease_id,
    tenantId: row.tenant_id,
    paymentId: row.payment_id,
    sourceType: row.source_type,
    sourceId: row.source_id,
    entryType: row.entry_type,
    categoryCode: row.category_code,
    accountCode: row.account_code,
    direction: row.direction,
    amount: toNumber(row.amount),
    currencyCode: row.currency_code,
    effectiveDate: toIsoDate(row.effective_date),
    status: row.status,
    reasonCode: row.reason_code,
    reasonText: row.reason_text,
    createdByUserId: row.created_by_user_id,
    createdAtIso: toIso(row.created_at)
  };
}

function requireOrganizationId(organizationId: string): void {
  if (!organizationId || organizationId.trim() === "") {
    throw new Error("organizationId is required for finance ledger operations");
  }
}

function assertBatchOrganization(input: PostLedgerBatchInput): void {
  requireOrganizationId(input.organizationId);
  for (const entry of input.entries) {
    if (entry.organizationId !== input.organizationId) {
      throw new Error("All batch ledger entries must share the batch organizationId");
    }
  }
}

function mapCategoryToPaymentKind(category: LedgerCategoryCode): PaymentKind {
  switch (category) {
    case "rent_charge":
      return "rent";
    case "prorated_rent_charge":
      return "prorated_rent";
    case "fee_charge":
    case "penalty_charge":
      return "fee";
    case "deposit_received":
    case "deposit_refund":
      return "deposit";
    default:
      return "other";
  }
}

/**
 * Categories whose trigger-forced direction cannot flip. Map to a reverse
 * category that produces the opposite economic effect on the same account.
 */
function buildReverseMapping(original: PostedLedgerEntry): {
  entryType: LedgerEntryType;
  categoryCode: LedgerCategoryCode;
  accountCode: LedgerAccountCode;
  direction: LedgerDirection;
} {
  if (original.categoryCode === "deposit_received") {
    return {
      entryType: "liability_movement",
      categoryCode: "deposit_refund",
      accountCode: "deposit_liability",
      direction: "debit"
    };
  }
  if (original.categoryCode === "deposit_refund") {
    return {
      entryType: "liability_movement",
      categoryCode: "deposit_received",
      accountCode: "deposit_liability",
      direction: "credit"
    };
  }
  if (original.accountCode === "tenant_receivable" && original.direction === "debit") {
    return {
      entryType: "adjustment",
      categoryCode: "credit_adjustment",
      accountCode: "tenant_receivable",
      direction: "credit"
    };
  }
  if (original.accountCode === "tenant_receivable" && original.direction === "credit") {
    return {
      entryType: "charge",
      categoryCode: "fee_charge",
      accountCode: "tenant_receivable",
      direction: "debit"
    };
  }
  if (original.categoryCode === "operating_expense_charge") {
    throw new Error(
      "OPERATING_EXPENSE_REVERSE_UNSUPPORTED: voidEntry then repost for expense corrections"
    );
  }

  throw new Error(`No reverse mapping for category ${original.categoryCode}`);
}

function isPoolLike(
  client: FinanceLedgerClient
): client is FinanceLedgerClient & { connect: () => Promise<PoolClient> } {
  // Pool has connect(); PoolClient (already checked-out) has release().
  return (
    typeof client.connect === "function" &&
    typeof (client as { release?: unknown }).release !== "function"
  );
}

async function withTransaction<T>(
  client: FinanceLedgerClient,
  callback: (tx: FinanceLedgerQueryable) => Promise<T>
): Promise<T> {
  if (!isPoolLike(client)) {
    // Already inside a caller-owned connection/transaction.
    return callback(client);
  }

  const tx = await client.connect();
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
}

async function findIdempotentExisting(
  queryable: FinanceLedgerQueryable,
  input: PostLedgerEntryInput
): Promise<PostedLedgerEntry | null> {
  if (!input.sourceType || !input.sourceId) {
    return null;
  }

  const result = await queryable.query<FinanceLedgerEntryRow>(
    `select ${ENTRY_SELECT}
     from finance_ledger_entries
     where organization_id = $1
       and source_type = $2
       and source_id = $3
       and entry_type = $4
       and category_code = $5
       and status = 'posted'
     order by ledger_event_id asc
     limit 1`,
    [input.organizationId, input.sourceType, input.sourceId, input.entryType, input.categoryCode]
  );

  return result.rows[0] ? mapEntry(result.rows[0]) : null;
}

async function insertEntry(
  queryable: FinanceLedgerQueryable,
  input: PostLedgerEntryInput
): Promise<PostedLedgerEntry> {
  requireOrganizationId(input.organizationId);

  if (!(input.amount > 0)) {
    throw new Error("Ledger entry amount must be greater than zero");
  }

  const existing = await findIdempotentExisting(queryable, input);
  if (existing) {
    return existing;
  }

  const direction = input.direction ?? "debit";

  try {
    const result = await queryable.query<FinanceLedgerEntryRow>(
      `insert into finance_ledger_entries (
         public_id, organization_id, lease_id, tenant_id, payment_id,
         source_type, source_id, entry_type, category_code, account_code,
         direction, amount, currency_code, effective_date, status,
         reason_code, reason_text, created_by_user_id
       )
       values (
         $1, $2, $3, $4, $5,
         $6, $7, $8, $9, $10,
         $11, $12, $13, $14::date, 'posted',
         $15, $16, $17
       )
       returning ${ENTRY_SELECT}`,
      [
        input.publicId,
        input.organizationId,
        input.leaseId ?? null,
        input.tenantId ?? null,
        input.paymentId ?? null,
        input.sourceType ?? null,
        input.sourceId ?? null,
        input.entryType,
        input.categoryCode,
        input.accountCode,
        direction,
        input.amount,
        input.currencyCode,
        input.effectiveDate,
        input.reasonCode ?? null,
        input.reasonText ?? null,
        input.createdByUserId ?? null
      ]
    );

    const row = result.rows[0];
    if (!row) {
      throw new Error("Failed to insert finance ledger entry");
    }
    return mapEntry(row);
  } catch (error) {
    const raced = await findIdempotentExisting(queryable, input);
    if (raced) {
      return raced;
    }

    if (input.publicId) {
      const byPublicId = await queryable.query<FinanceLedgerEntryRow>(
        `select ${ENTRY_SELECT}
         from finance_ledger_entries
         where public_id = $1
         limit 1`,
        [input.publicId]
      );
      if (byPublicId.rows[0]) {
        return mapEntry(byPublicId.rows[0]);
      }
    }

    throw error;
  }
}

function buildPropertyLeaseJoinFilter(
  filters: LedgerReportFilters,
  startIndex: number
): { joinSql: string; whereExtra: string; values: unknown[]; nextIndex: number } {
  const values: unknown[] = [];
  let idx = startIndex;
  let whereExtra = "";
  // Always join lease→unit→property when property or lease scope is needed;
  // left join so orphan ledger rows without lease still appear in org totals.
  const joinSql = `
    left join leases l on l.id = fle.lease_id
    left join units u on u.id = l.unit_id
    left join properties pr on pr.id = u.property_id`;

  if (filters.propertyId) {
    whereExtra += ` and pr.id = $${idx++}`;
    values.push(filters.propertyId);
  }
  if (filters.propertyIds && filters.propertyIds.length > 0) {
    whereExtra += ` and pr.id = any($${idx++}::text[])`;
    values.push([...filters.propertyIds]);
  } else if (filters.propertyIds && filters.propertyIds.length === 0) {
    whereExtra += " and false";
  }
  if (filters.leaseIds && filters.leaseIds.length > 0) {
    whereExtra += ` and fle.lease_id = any($${idx++}::text[])`;
    values.push([...filters.leaseIds]);
  } else if (filters.leaseIds && filters.leaseIds.length === 0) {
    whereExtra += " and false";
  }

  return { joinSql, whereExtra, values, nextIndex: idx };
}

function toCurrencyTotals(rows: CurrencyAmountRow[]): LedgerCurrencyTotal[] {
  return rows.map((row) => ({
    currencyCode: row.currency_code,
    amount: toNumber(row.amount)
  }));
}

function asOfOperator(comparison: LedgerAsOfFilters["comparison"]): "<" | "<=" {
  return comparison === "lt" ? "<" : "<=";
}

function buildExpenseScopeFilter(
  filters: Pick<
    LedgerReportFilters,
    "propertyId" | "propertyIds" | "includeOrgGeneralExpenses"
  >,
  startIndex: number
): { whereExtra: string; values: unknown[]; nextIndex: number } {
  const values: unknown[] = [];
  let idx = startIndex;
  let whereExtra = "";

  if (filters.propertyId) {
    whereExtra += ` and e.property_id = $${idx++}`;
    values.push(filters.propertyId);
  }
  if (filters.propertyIds && filters.propertyIds.length > 0) {
    whereExtra += ` and e.property_id = any($${idx++}::text[])`;
    values.push([...filters.propertyIds]);
  } else if (filters.propertyIds && filters.propertyIds.length === 0) {
    whereExtra += " and false";
  }
  if (filters.includeOrgGeneralExpenses === false) {
    whereExtra += " and e.property_id is not null";
  }

  return { whereExtra, values, nextIndex: idx };
}

function toIsoTimestamp(value: string | Date | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return value instanceof Date ? value.toISOString() : value;
}

async function sumAccountPeriodMovements(
  client: FinanceLedgerQueryable,
  accountCode: "tenant_receivable" | "deposit_liability",
  filters: LedgerReportFilters
): Promise<LedgerPeriodMovementTotals> {
  requireOrganizationId(filters.organizationId);
  const scope = buildPropertyLeaseJoinFilter(filters, 4);
  const values: unknown[] = [filters.organizationId, filters.from, filters.to, ...scope.values];
  const result = await client.query<{
    currency_code: string;
    debit_amount: string | number;
    credit_amount: string | number;
  }>(
    `select fle.currency_code,
            coalesce(sum(case when fle.direction = 'debit' then fle.amount else 0 end), 0) as debit_amount,
            coalesce(sum(case when fle.direction = 'credit' then fle.amount else 0 end), 0) as credit_amount
     from finance_ledger_entries fle
     ${scope.joinSql}
     where fle.organization_id = $1
       and fle.status = 'posted'
       and fle.account_code = '${accountCode}'
       and fle.effective_date >= $2::date
       and fle.effective_date <= $3::date
       ${scope.whereExtra}
     group by fle.currency_code
     order by fle.currency_code`,
    values
  );

  return {
    debits: result.rows.map((row) => ({
      currencyCode: row.currency_code,
      amount: toNumber(row.debit_amount)
    })),
    credits: result.rows.map((row) => ({
      currencyCode: row.currency_code,
      amount: toNumber(row.credit_amount)
    }))
  };
}

function foldPropertyAggregates(
  rows: Array<{
    property_id: string | null;
    property_name: string | null;
    currency_code: string;
    amount: string | number;
    entry_count: string | number;
  }>
): LedgerPropertyAggregate[] {
  const map = new Map<
    string,
    {
      propertyId: string | null;
      propertyName: string;
      entryCount: number;
      totals: Map<string, number>;
    }
  >();

  for (const row of rows) {
    const key = row.property_id ?? "general";
    const entry = map.get(key) ?? {
      propertyId: row.property_id,
      propertyName: row.property_name ?? GENERAL_BUCKET,
      entryCount: 0,
      totals: new Map<string, number>()
    };
    entry.entryCount += toNumber(row.entry_count);
    entry.totals.set(
      row.currency_code,
      (entry.totals.get(row.currency_code) ?? 0) + toNumber(row.amount)
    );
    map.set(key, entry);
  }

  return [...map.values()].map((entry) => ({
    propertyId: entry.propertyId,
    propertyName: entry.propertyName,
    entryCount: entry.entryCount,
    totals: [...entry.totals.entries()]
      .map(([currencyCode, amount]) => ({ currencyCode, amount }))
      .sort((a, b) => a.currencyCode.localeCompare(b.currencyCode, "fr"))
  }));
}

function foldMonthlyAggregates(
  rows: Array<{ month: string; currency_code: string; amount: string | number }>
): LedgerMonthlyAggregate[] {
  const monthlyMap = new Map<string, Map<string, number>>();
  for (const row of rows) {
    const month = row.month.slice(0, 7);
    const totals = monthlyMap.get(month) ?? new Map<string, number>();
    totals.set(row.currency_code, (totals.get(row.currency_code) ?? 0) + toNumber(row.amount));
    monthlyMap.set(month, totals);
  }

  return [...monthlyMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, totals]) => ({
      month,
      totals: [...totals.entries()]
        .map(([currencyCode, amount]) => ({ currencyCode, amount }))
        .sort((a, b) => a.currencyCode.localeCompare(b.currencyCode, "fr"))
    }));
}

export function createPostgresFinanceLedgerRepository(
  client: FinanceLedgerQueryable
): FinanceLedgerRepository {
  const txCapableClient = client as FinanceLedgerClient;
  const repository: FinanceLedgerRepository = {
    async postEntry(input: PostLedgerEntryInput): Promise<PostedLedgerEntry> {
      return insertEntry(client, input);
    },

    async postEntries(input: PostLedgerBatchInput): Promise<PostedLedgerEntry[]> {
      assertBatchOrganization(input);
      if (input.entries.length === 0) {
        return [];
      }

      return withTransaction(txCapableClient, async (tx) => {
        const posted: PostedLedgerEntry[] = [];
        for (const entry of input.entries) {
          posted.push(await insertEntry(tx, entry));
        }
        return posted;
      });
    },

    async findBySource(
      organizationId: string,
      sourceType: string,
      sourceId: string
    ): Promise<PostedLedgerEntry[]> {
      requireOrganizationId(organizationId);
      const result = await client.query<FinanceLedgerEntryRow>(
        `select ${ENTRY_SELECT}
         from finance_ledger_entries
         where organization_id = $1
           and source_type = $2
           and source_id = $3
         order by ledger_event_id asc`,
        [organizationId, sourceType, sourceId]
      );
      return result.rows.map(mapEntry);
    },

    async findBySourcePrefix(
      organizationId: string,
      sourceType: string,
      sourceIdPrefix: string
    ): Promise<PostedLedgerEntry[]> {
      requireOrganizationId(organizationId);
      const result = await client.query<FinanceLedgerEntryRow>(
        `select ${ENTRY_SELECT}
         from finance_ledger_entries
         where organization_id = $1
           and source_type = $2
           and (
             source_id = $3
             or source_id like $3 || ':%'
           )
         order by ledger_event_id asc`,
        [organizationId, sourceType, sourceIdPrefix]
      );
      return result.rows.map(mapEntry);
    },

    async findPostedByPaymentId(
      organizationId: string,
      paymentId: string
    ): Promise<PostedLedgerEntry[]> {
      requireOrganizationId(organizationId);
      const result = await client.query<FinanceLedgerEntryRow>(
        `select ${ENTRY_SELECT}
         from finance_ledger_entries
         where organization_id = $1
           and payment_id = $2
           and status = 'posted'
         order by ledger_event_id asc`,
        [organizationId, paymentId]
      );
      return result.rows.map(mapEntry);
    },

    async getLatestEventId(organizationId: string): Promise<number | null> {
      requireOrganizationId(organizationId);
      const result = await client.query<{ max_id: string | number | null }>(
        `select max(ledger_event_id) as max_id
         from finance_ledger_entries
         where organization_id = $1`,
        [organizationId]
      );
      const value = result.rows[0]?.max_id;
      return value === null || value === undefined ? null : toNumber(value);
    },

    async sumLeaseReceivableBalance(
      organizationId: string,
      leaseId: string,
      currencyCode = "USD"
    ): Promise<LeaseLedgerBalance | null> {
      requireOrganizationId(organizationId);
      const result = await client.query<BalanceRow>(
        `select
           coalesce(sum(
             case
               when direction = 'debit' then amount
               when direction = 'credit' then -amount
               else 0
             end
           ), 0) as balance,
           $3::text as currency_code
         from finance_ledger_entries
         where organization_id = $1
           and lease_id = $2
           and account_code = 'tenant_receivable'
           and currency_code = $3
           and status = 'posted'`,
        [organizationId, leaseId, currencyCode]
      );

      const row = result.rows[0];
      if (!row) {
        return null;
      }

      return {
        leaseId,
        organizationId,
        currencyCode,
        receivableBalance: toNumber(row.balance ?? 0)
      };
    },

    async sumDepositLiabilityBalance(
      organizationId: string,
      leaseId: string | null,
      currencyCode = "USD"
    ): Promise<DepositLiabilityBalance | null> {
      requireOrganizationId(organizationId);
      const values: unknown[] = [organizationId, currencyCode];
      let leaseClause = "";
      if (leaseId !== null) {
        values.push(leaseId);
        leaseClause = `and lease_id = $3`;
      }

      const result = await client.query<BalanceRow>(
        `select
           coalesce(sum(
             case
               when direction = 'credit' then amount
               when direction = 'debit' then -amount
               else 0
             end
           ), 0) as balance,
           $2::text as currency_code
         from finance_ledger_entries
         where organization_id = $1
           and account_code = 'deposit_liability'
           and currency_code = $2
           and status = 'posted'
           ${leaseClause}`,
        values
      );

      const row = result.rows[0];
      if (!row) {
        return null;
      }

      return {
        leaseId,
        organizationId,
        currencyCode,
        liabilityBalance: toNumber(row.balance ?? 0)
      };
    },

    async sumOrgDepositLiabilityBalance(
      organizationId: string,
      options?: { leaseIds?: readonly string[] | null; currencyCode?: string | null }
    ): Promise<LedgerCurrencyTotal[]> {
      requireOrganizationId(organizationId);
      const values: unknown[] = [organizationId];
      let idx = 2;
      let extra = "";
      if (options?.currencyCode) {
        extra += ` and currency_code = $${idx++}`;
        values.push(options.currencyCode);
      }
      if (options?.leaseIds && options.leaseIds.length > 0) {
        extra += ` and lease_id = any($${idx++}::text[])`;
        values.push([...options.leaseIds]);
      } else if (options?.leaseIds && options.leaseIds.length === 0) {
        return [];
      }

      const result = await client.query<CurrencyAmountRow>(
        `select
           currency_code,
           coalesce(sum(
             case
               when direction = 'credit' then amount
               when direction = 'debit' then -amount
               else 0
             end
           ), 0) as amount
         from finance_ledger_entries
         where organization_id = $1
           and account_code = 'deposit_liability'
           and status = 'posted'
           ${extra}
         group by currency_code
         order by currency_code`,
        values
      );

      return toCurrencyTotals(result.rows);
    },

    async sumReceivableBalancesAsOf(filters: LedgerAsOfFilters): Promise<LedgerCurrencyTotal[]> {
      requireOrganizationId(filters.organizationId);
      const scope = buildPropertyLeaseJoinFilter(
        {
          organizationId: filters.organizationId,
          from: filters.asOf,
          to: filters.asOf,
          propertyId: filters.propertyId,
          propertyIds: filters.propertyIds,
          leaseIds: filters.leaseIds
        },
        3
      );
      const values: unknown[] = [filters.organizationId, filters.asOf, ...scope.values];
      const result = await client.query<CurrencyAmountRow>(
        `select fle.currency_code,
                coalesce(sum(
                  case
                    when fle.direction = 'debit' then fle.amount
                    when fle.direction = 'credit' then -fle.amount
                    else 0
                  end
                ), 0) as amount
         from finance_ledger_entries fle
         ${scope.joinSql}
         where fle.organization_id = $1
           and fle.status = 'posted'
           and fle.account_code = 'tenant_receivable'
           and fle.effective_date ${asOfOperator(filters.comparison)} $2::date
           ${scope.whereExtra}
         group by fle.currency_code
         order by fle.currency_code`,
        values
      );
      return toCurrencyTotals(result.rows);
    },

    async sumReceivablePeriodMovements(
      filters: LedgerReportFilters
    ): Promise<LedgerPeriodMovementTotals> {
      return sumAccountPeriodMovements(client, "tenant_receivable", filters);
    },

    async sumDepositLiabilityBalancesAsOf(
      filters: LedgerAsOfFilters
    ): Promise<LedgerCurrencyTotal[]> {
      requireOrganizationId(filters.organizationId);
      const scope = buildPropertyLeaseJoinFilter(
        {
          organizationId: filters.organizationId,
          from: filters.asOf,
          to: filters.asOf,
          propertyId: filters.propertyId,
          propertyIds: filters.propertyIds,
          leaseIds: filters.leaseIds
        },
        3
      );
      const values: unknown[] = [filters.organizationId, filters.asOf, ...scope.values];
      const result = await client.query<CurrencyAmountRow>(
        `select fle.currency_code,
                coalesce(sum(
                  case
                    when fle.direction = 'credit' then fle.amount
                    when fle.direction = 'debit' then -fle.amount
                    else 0
                  end
                ), 0) as amount
         from finance_ledger_entries fle
         ${scope.joinSql}
         where fle.organization_id = $1
           and fle.status = 'posted'
           and fle.account_code = 'deposit_liability'
           and fle.effective_date ${asOfOperator(filters.comparison)} $2::date
           ${scope.whereExtra}
         group by fle.currency_code
         order by fle.currency_code`,
        values
      );
      return toCurrencyTotals(result.rows);
    },

    async sumDepositLiabilityPeriodMovements(
      filters: LedgerReportFilters
    ): Promise<LedgerPeriodMovementTotals> {
      return sumAccountPeriodMovements(client, "deposit_liability", filters);
    },

    async listEntriesUpToEventId(
      organizationId: string,
      upToEventId: number,
      options?: { leaseId?: string }
    ): Promise<PostedLedgerEntry[]> {
      requireOrganizationId(organizationId);
      const values: unknown[] = [organizationId, upToEventId];
      let leaseClause = "";
      if (options?.leaseId) {
        values.push(options.leaseId);
        leaseClause = `and lease_id = $3`;
      }

      const result = await client.query<FinanceLedgerEntryRow>(
        `select ${ENTRY_SELECT}
         from finance_ledger_entries
         where organization_id = $1
           and ledger_event_id <= $2
           and status = 'posted'
           ${leaseClause}
         order by ledger_event_id asc`,
        values
      );
      return result.rows.map(mapEntry);
    },

    async voidEntry(input: VoidLedgerEntryInput): Promise<PostedLedgerEntry> {
      requireOrganizationId(input.organizationId);
      const result = await client.query<FinanceLedgerEntryRow>(
        `update finance_ledger_entries
         set status = 'voided',
             reason_code = coalesce($3, reason_code),
             reason_text = coalesce($4, reason_text)
         where organization_id = $1
           and ledger_event_id = $2
           and status = 'posted'
         returning ${ENTRY_SELECT}`,
        [
          input.organizationId,
          input.ledgerEventId,
          input.reasonCode ?? null,
          input.reasonText ?? null
        ]
      );

      const row = result.rows[0];
      if (!row) {
        throw new Error("LEDGER_ENTRY_NOT_FOUND_OR_NOT_POSTED");
      }
      return mapEntry(row);
    },

    async reversePostedEntry(input: ReversePostedEntryInput): Promise<PostedLedgerEntry> {
      requireOrganizationId(input.organizationId);

      const existingResult = await client.query<FinanceLedgerEntryRow>(
        `select ${ENTRY_SELECT}
         from finance_ledger_entries
         where organization_id = $1
           and ledger_event_id = $2
         limit 1`,
        [input.organizationId, input.ledgerEventId]
      );
      const originalRow = existingResult.rows[0];
      if (!originalRow) {
        throw new Error("LEDGER_ENTRY_NOT_FOUND");
      }
      const original = mapEntry(originalRow);
      if (original.status !== "posted") {
        throw new Error("LEDGER_ENTRY_NOT_POSTED");
      }

      const reverse = buildReverseMapping(original);
      const publicId = input.createPublicId();
      const baseSourceId = original.sourceId ?? `event:${original.ledgerEventId}`;
      const reverseSourceId = `${baseSourceId}:void:${publicId}`;

      return insertEntry(client, {
        publicId,
        organizationId: original.organizationId,
        leaseId: original.leaseId,
        tenantId: original.tenantId,
        paymentId: original.paymentId,
        sourceType: original.sourceType ?? "reversal",
        sourceId: reverseSourceId,
        entryType: reverse.entryType,
        categoryCode: reverse.categoryCode,
        accountCode: reverse.accountCode,
        direction: reverse.direction,
        amount: original.amount,
        currencyCode: original.currencyCode,
        effectiveDate: input.effectiveDate ?? original.effectiveDate,
        reasonCode: input.reasonCode ?? "reversal",
        reasonText:
          input.reasonText ??
          `Reversal of ledger_event_id=${original.ledgerEventId} (${original.categoryCode})`,
        createdByUserId: input.createdByUserId ?? null
      });
    },

    async sumCollectedRevenue(filters: LedgerReportFilters): Promise<SumCollectedRevenueResult> {
      requireOrganizationId(filters.organizationId);
      const baseValues: unknown[] = [filters.organizationId, filters.from, filters.to];
      const scope = buildPropertyLeaseJoinFilter(filters, 4);
      const values = [...baseValues, ...scope.values];
      const where = `
        fle.organization_id = $1
        and fle.status = 'posted'
        and fle.category_code = 'tenant_payment'
        and fle.direction = 'credit'
        and fle.effective_date >= $2::date
        and fle.effective_date <= $3::date
        ${scope.whereExtra}`;

      const revenueResult = await client.query<CurrencyAmountRow>(
        `select fle.currency_code,
                coalesce(sum(fle.amount), 0) as amount,
                count(*)::int as entry_count
         from finance_ledger_entries fle
         ${scope.joinSql}
         where ${where}
         group by fle.currency_code
         order by fle.currency_code`,
        values
      );

      const propertyResult = await client.query<{
        property_id: string | null;
        property_name: string | null;
        currency_code: string;
        amount: string | number;
        entry_count: string | number;
      }>(
        `select pr.id as property_id,
                coalesce(pr.name, 'Portefeuille hors mapping') as property_name,
                fle.currency_code,
                coalesce(sum(fle.amount), 0) as amount,
                count(*)::int as entry_count
         from finance_ledger_entries fle
         ${scope.joinSql}
         where ${where}
         group by pr.id, pr.name, fle.currency_code
         order by coalesce(pr.name, 'Portefeuille hors mapping')`,
        values
      );

      const monthlyResult = await client.query<{
        month: string;
        currency_code: string;
        amount: string | number;
      }>(
        `select to_char(date_trunc('month', fle.effective_date), 'YYYY-MM') as month,
                fle.currency_code,
                coalesce(sum(fle.amount), 0) as amount
         from finance_ledger_entries fle
         ${scope.joinSql}
         where ${where}
         group by date_trunc('month', fle.effective_date), fle.currency_code
         order by date_trunc('month', fle.effective_date), fle.currency_code`,
        values
      );

      const propertyAggregates = foldPropertyAggregates(propertyResult.rows);

      return {
        revenueTotals: toCurrencyTotals(revenueResult.rows),
        recordedPaymentCount: revenueResult.rows.reduce(
          (sum, row) => sum + toNumber(row.entry_count ?? 0),
          0
        ),
        propertyRevenue: propertyAggregates
          .filter((item): item is LedgerPropertyAggregate & { propertyId: string } =>
            Boolean(item.propertyId)
          )
          .map((item) => ({
            propertyId: item.propertyId,
            propertyName: item.propertyName,
            paymentCount: item.entryCount,
            totals: item.totals
          })),
        monthlyRevenue: foldMonthlyAggregates(monthlyResult.rows)
      };
    },

    async sumDepositLiabilityActivity(
      filters: LedgerReportFilters
    ): Promise<SumDepositLiabilityActivityResult> {
      requireOrganizationId(filters.organizationId);
      const baseValues: unknown[] = [filters.organizationId, filters.from, filters.to];
      const scope = buildPropertyLeaseJoinFilter(filters, 4);
      const values = [...baseValues, ...scope.values];
      const where = `
        fle.organization_id = $1
        and fle.status = 'posted'
        and fle.category_code = 'deposit_received'
        and fle.direction = 'credit'
        and fle.effective_date >= $2::date
        and fle.effective_date <= $3::date
        ${scope.whereExtra}`;

      const result = await client.query<CurrencyAmountRow>(
        `select fle.currency_code,
                coalesce(sum(fle.amount), 0) as amount,
                count(*)::int as entry_count
         from finance_ledger_entries fle
         ${scope.joinSql}
         where ${where}
         group by fle.currency_code
         order by fle.currency_code`,
        values
      );

      return {
        depositLiabilityTotals: toCurrencyTotals(result.rows),
        recordedDepositCount: result.rows.reduce(
          (sum, row) => sum + toNumber(row.entry_count ?? 0),
          0
        )
      };
    },

    async sumOperatingExpenses(filters: LedgerReportFilters): Promise<SumOperatingExpensesResult> {
      requireOrganizationId(filters.organizationId);
      const scope = buildExpenseScopeFilter(filters, 4);
      const values: unknown[] = [filters.organizationId, filters.from, filters.to, ...scope.values];

      const where = `
        fle.organization_id = $1
        and fle.status = 'posted'
        and fle.category_code = 'operating_expense_charge'
        and fle.direction = 'debit'
        and fle.effective_date >= $2::date
        and fle.effective_date <= $3::date
        ${scope.whereExtra}`;

      const joinExpenses = `
        left join expenses e
          on fle.source_type = 'expense'
         and fle.source_id = e.id
        left join properties p on p.id = e.property_id`;

      const totalsResult = await client.query<CurrencyAmountRow>(
        `select fle.currency_code,
                coalesce(sum(fle.amount), 0) as amount,
                count(*)::int as entry_count
         from finance_ledger_entries fle
         ${joinExpenses}
         where ${where}
         group by fle.currency_code
         order by fle.currency_code`,
        values
      );

      const propertyResult = await client.query<{
        property_id: string | null;
        property_name: string | null;
        currency_code: string;
        amount: string | number;
        entry_count: string | number;
      }>(
        `select e.property_id,
                coalesce(p.name, '${GENERAL_BUCKET}') as property_name,
                fle.currency_code,
                coalesce(sum(fle.amount), 0) as amount,
                count(*)::int as entry_count
         from finance_ledger_entries fle
         ${joinExpenses}
         where ${where}
         group by e.property_id, p.name, fle.currency_code
         order by coalesce(p.name, '${GENERAL_BUCKET}')`,
        values
      );

      const monthlyResult = await client.query<{
        month: string;
        currency_code: string;
        amount: string | number;
      }>(
        `select to_char(date_trunc('month', fle.effective_date), 'YYYY-MM') as month,
                fle.currency_code,
                coalesce(sum(fle.amount), 0) as amount
         from finance_ledger_entries fle
         ${joinExpenses}
         where ${where}
         group by date_trunc('month', fle.effective_date), fle.currency_code
         order by date_trunc('month', fle.effective_date), fle.currency_code`,
        values
      );

      const propertyExpenses = foldPropertyAggregates(propertyResult.rows).map((item) => ({
        ...item,
        expenseCount: item.entryCount
      }));

      return {
        totals: toCurrencyTotals(totalsResult.rows),
        recordedExpenseCount: totalsResult.rows.reduce(
          (sum, row) => sum + toNumber(row.entry_count ?? 0),
          0
        ),
        propertyExpenses: propertyExpenses.map((item) => ({
          propertyId: item.propertyId,
          propertyName: item.propertyName,
          entryCount: item.entryCount,
          totals: item.totals
        })),
        monthlyExpenses: foldMonthlyAggregates(monthlyResult.rows)
      };
    },

    async listRevenueLedgerPage(
      input: ListRevenueLedgerPageInput
    ): Promise<ListRevenueLedgerPageResult> {
      requireOrganizationId(input.organizationId);
      const limit = Math.min(Math.max(1, Math.floor(input.limit || 50)), 50);
      const values: unknown[] = [input.organizationId, input.from, input.to];
      let idx = 4;
      const scope = buildPropertyLeaseJoinFilter(input, idx);
      values.push(...scope.values);
      idx = scope.nextIndex;

      let cursorClause = "";
      if (input.cursor) {
        const [effectiveDate, eventId] = input.cursor.split("|");
        if (effectiveDate && eventId) {
          cursorClause = ` and (fle.effective_date, fle.ledger_event_id) < ($${idx++}::date, $${idx++}::bigint)`;
          values.push(effectiveDate, Number(eventId));
        }
      }
      values.push(limit + 1);

      const result = await client.query<{
        ledger_event_id: string | number;
        public_id: string;
        payment_id: string | null;
        property_id: string | null;
        property_name: string | null;
        unit_number: string | null;
        tenant_name: string | null;
        effective_date: string | Date;
        due_date: string | Date | null;
        payment_kind: string | null;
        category_code: LedgerCategoryCode;
        currency_code: string;
        amount: string | number;
        note: string | null;
        original_amount: string | number | null;
        original_currency_code: string | null;
        applied_rate: string | number | null;
        exchange_rate_id: string | null;
        converted_amount: string | number | null;
        rate_selected_at: string | Date | null;
        application_created_at: string | Date | null;
        invoice_remaining_amount: string | number | null;
        invoice_currency_code: string | null;
      }>(
        `select
           fle.ledger_event_id,
           fle.public_id,
           fle.payment_id,
           pr.id as property_id,
           coalesce(pr.name, 'Portefeuille hors mapping') as property_name,
           coalesce(u.unit_number, '-') as unit_number,
           coalesce(t.full_name, 'Locataire') as tenant_name,
           fle.effective_date,
           p.due_date,
           p.payment_kind,
           fle.category_code,
           fle.currency_code,
           fle.amount,
           p.note,
           ipa.original_amount,
           ipa.original_currency_code,
           ipa.applied_rate,
           ipa.exchange_rate_id,
           ipa.converted_amount,
           ipa.rate_selected_at,
           ipa.created_at as application_created_at,
           case
             when inv.id is null then null
             else (inv.total_amount - inv.amount_paid)
           end as invoice_remaining_amount,
           inv.currency_code as invoice_currency_code
         from finance_ledger_entries fle
         ${scope.joinSql}
         left join payments p on p.id = fle.payment_id
         left join tenants t on t.id = coalesce(fle.tenant_id, p.tenant_id)
         left join invoice_payment_applications ipa
           on ipa.organization_id = fle.organization_id
          and ipa.payment_id = fle.payment_id
         left join invoices inv
           on inv.id = ipa.invoice_id
          and inv.organization_id = fle.organization_id
         where fle.organization_id = $1
           and fle.status = 'posted'
           and fle.category_code = 'tenant_payment'
           and fle.direction = 'credit'
           and fle.effective_date >= $2::date
           and fle.effective_date <= $3::date
           ${scope.whereExtra}
           ${cursorClause}
         order by fle.effective_date desc, fle.ledger_event_id desc
         limit $${idx}`,
        values
      );

      const hasMore = result.rows.length > limit;
      const rows = hasMore ? result.rows.slice(0, limit) : result.rows;
      const last = rows[rows.length - 1];

      const mapped: RevenueLedgerPageRow[] = rows.map((row) => ({
        ledgerEventId: toNumber(row.ledger_event_id),
        publicId: row.public_id,
        paymentId: row.payment_id,
        propertyId: row.property_id,
        propertyName: row.property_name ?? "Portefeuille hors mapping",
        unitNumber: row.unit_number ?? "-",
        tenantName: row.tenant_name ?? "Locataire",
        paidDate: toIsoDate(row.effective_date),
        dueDate: row.due_date ? toIsoDate(row.due_date) : toIsoDate(row.effective_date),
        paymentKind: (row.payment_kind as PaymentKind | null) ?? mapCategoryToPaymentKind(row.category_code),
        categoryCode: row.category_code,
        currencyCode: row.currency_code,
        amount: toNumber(row.amount),
        note: row.note,
        originalAmount:
          row.original_amount === null || row.original_amount === undefined
            ? null
            : toNumber(row.original_amount),
        originalCurrencyCode: row.original_currency_code,
        appliedRate:
          row.applied_rate === null || row.applied_rate === undefined
            ? null
            : toNumber(row.applied_rate),
        exchangeRateId: row.exchange_rate_id,
        convertedAmount:
          row.converted_amount === null || row.converted_amount === undefined
            ? null
            : toNumber(row.converted_amount),
        rateSelectedAtIso:
          toIsoTimestamp(row.rate_selected_at) ?? toIsoTimestamp(row.application_created_at),
        invoiceRemainingAmount:
          row.invoice_remaining_amount === null || row.invoice_remaining_amount === undefined
            ? null
            : toNumber(row.invoice_remaining_amount),
        invoiceCurrencyCode: row.invoice_currency_code
      }));

      return {
        rows: mapped,
        nextCursor:
          hasMore && last
            ? `${toIsoDate(last.effective_date)}|${toNumber(last.ledger_event_id)}`
            : null
      };
    },

    async listExpenseLedgerPage(
      input: ListExpenseLedgerPageInput
    ): Promise<ListExpenseLedgerPageResult> {
      requireOrganizationId(input.organizationId);
      const limit = Math.min(Math.max(1, Math.floor(input.limit || 50)), 50);
      const values: unknown[] = [input.organizationId, input.from, input.to];
      const scope = buildExpenseScopeFilter(input, 4);
      values.push(...scope.values);
      let idx = scope.nextIndex;

      let cursorClause = "";
      if (input.cursor) {
        const [effectiveDate, eventId] = input.cursor.split("|");
        if (effectiveDate && eventId) {
          cursorClause = ` and (fle.effective_date, fle.ledger_event_id) < ($${idx++}::date, $${idx++}::bigint)`;
          values.push(effectiveDate, Number(eventId));
        }
      }
      values.push(limit + 1);

      const result = await client.query<{
        ledger_event_id: string | number;
        public_id: string;
        expense_id: string | null;
        property_id: string | null;
        property_name: string | null;
        unit_id: string | null;
        unit_label: string | null;
        title: string | null;
        category: string | null;
        vendor_name: string | null;
        payee_name: string | null;
        effective_date: string | Date;
        currency_code: string;
        amount: string | number;
        note: string | null;
        reason_text: string | null;
      }>(
        `select
           fle.ledger_event_id,
           fle.public_id,
           e.id as expense_id,
           e.property_id,
           coalesce(p.name, '${GENERAL_BUCKET}') as property_name,
           e.unit_id,
           u.unit_number as unit_label,
           coalesce(e.title, fle.reason_text, 'Dépense') as title,
           e.category,
           e.vendor_name,
           e.payee_name,
           fle.effective_date,
           fle.currency_code,
           fle.amount,
           e.note,
           fle.reason_text
         from finance_ledger_entries fle
         left join expenses e
           on fle.source_type = 'expense'
          and fle.source_id = e.id
         left join properties p on p.id = e.property_id
         left join units u on u.id = e.unit_id
         where fle.organization_id = $1
           and fle.status = 'posted'
           and fle.category_code = 'operating_expense_charge'
           and fle.direction = 'debit'
           and fle.effective_date >= $2::date
           and fle.effective_date <= $3::date
           ${scope.whereExtra}
           ${cursorClause}
         order by fle.effective_date desc, fle.ledger_event_id desc
         limit $${idx}`,
        values
      );

      const hasMore = result.rows.length > limit;
      const rows = hasMore ? result.rows.slice(0, limit) : result.rows;
      const last = rows[rows.length - 1];

      const mapped: LedgerExpensePageRow[] = rows.map((row) => ({
        ledgerEventId: toNumber(row.ledger_event_id),
        publicId: row.public_id,
        expenseId: row.expense_id,
        propertyId: row.property_id,
        propertyName: row.property_name ?? GENERAL_BUCKET,
        unitId: row.unit_id,
        unitLabel: row.unit_label,
        title: row.title ?? "Dépense",
        category: row.category,
        vendorName: row.vendor_name,
        payeeName: row.payee_name,
        expenseDate: toIsoDate(row.effective_date),
        currencyCode: row.currency_code,
        amount: toNumber(row.amount),
        note: row.note
      }));

      return {
        rows: mapped,
        nextCursor:
          hasMore && last
            ? `${toIsoDate(last.effective_date)}|${toNumber(last.ledger_event_id)}`
            : null
      };
    },

    async sumDashboardCollectedInPeriod(
      organizationId: string,
      currencyCode: string,
      monthStart: string,
      monthEndExclusive: string
    ): Promise<number> {
      requireOrganizationId(organizationId);
      const result = await client.query<{ amount: string | number | null }>(
        `select coalesce(sum(amount), 0) as amount
         from finance_ledger_entries
         where organization_id = $1
           and currency_code = $2
           and status = 'posted'
           and category_code = 'tenant_payment'
           and direction = 'credit'
           and effective_date >= $3::date
           and effective_date < $4::date`,
        [organizationId, currencyCode, monthStart, monthEndExclusive]
      );
      return toNumber(result.rows[0]?.amount ?? 0);
    },

    async sumDashboardCollectedByMonth(
      organizationId: string,
      currencyCode: string,
      fromDate: string,
      toDateExclusive: string
    ): Promise<Array<{ month: string; collectedAmount: number }>> {
      requireOrganizationId(organizationId);
      const result = await client.query<{
        month: string;
        collected_amount: string | number;
      }>(
        `select
           to_char(date_trunc('month', effective_date), 'YYYY-MM') as month,
           coalesce(sum(amount), 0) as collected_amount
         from finance_ledger_entries
         where organization_id = $1
           and currency_code = $2
           and status = 'posted'
           and category_code = 'tenant_payment'
           and direction = 'credit'
           and effective_date >= $3::date
           and effective_date < $4::date
         group by date_trunc('month', effective_date)
         order by 1`,
        [organizationId, currencyCode, fromDate, toDateExclusive]
      );

      return result.rows.map((row) => ({
        month: row.month.slice(0, 7),
        collectedAmount: toNumber(row.collected_amount)
      }));
    }
  };

  return repository;
}

export function createFinanceLedgerRepositoryFromEnv(
  env: DatabaseEnvSource
): FinanceLedgerRepository {
  const envResult = readDatabaseEnv(env);
  if (!envResult.success) {
    throw new Error(envResult.error);
  }

  const pool = getSharedPool(envResult.data.connectionString);
  return createPostgresFinanceLedgerRepository(pool);
}
