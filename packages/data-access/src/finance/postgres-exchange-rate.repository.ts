import { type PoolClient, type QueryResultRow } from "pg";
import {
  normalizeRate,
  type ExchangeRateQuotation
} from "@hhousing/domain";
import { getSharedPool } from "../pg-pool";
import { readDatabaseEnv, type DatabaseEnvSource } from "../database/database-env";
import type {
  AppendExchangeRateRecordInput,
  ExchangeRateRepository,
  ListApplicableExchangeRatesInput
} from "./exchange-rate-record.types";

interface ExchangeRateRow extends QueryResultRow {
  id: string;
  organization_id: string;
  base_currency: string;
  quote_currency: string;
  rate: string | number;
  effective_date: string | Date;
  created_by_user_id: string | null;
  created_at: string | Date;
}

export interface ExchangeRateQueryable {
  query<Row extends QueryResultRow>(
    text: string,
    values?: readonly unknown[]
  ): Promise<{ rows: Row[]; rowCount?: number | null }>;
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

function rateToString(value: string | number): string {
  if (typeof value === "number") {
    return String(value);
  }
  return value;
}

function mapRate(row: ExchangeRateRow): ExchangeRateQuotation {
  return {
    id: row.id,
    organizationId: row.organization_id,
    baseCurrency: row.base_currency,
    quoteCurrency: row.quote_currency,
    rate: normalizeRate(rateToString(row.rate)),
    effectiveDate: toIsoDate(row.effective_date),
    createdAtIso: toIso(row.created_at),
    createdByUserId: row.created_by_user_id
  };
}

function normalizeCurrency(code: string): string {
  return code.trim().toUpperCase();
}

function createId(): string {
  return `er_${crypto.randomUUID().replace(/-/g, "")}`;
}

const RATE_SELECT = `
  id, organization_id, base_currency, quote_currency, rate,
  effective_date, created_by_user_id, created_at
`;

export function createPostgresExchangeRateRepository(
  client: ExchangeRateQueryable
): ExchangeRateRepository {
  return {
    async append(input: AppendExchangeRateRecordInput): Promise<ExchangeRateQuotation> {
      const baseCurrency = normalizeCurrency(input.baseCurrency);
      const quoteCurrency = normalizeCurrency(input.quoteCurrency);
      if (baseCurrency === quoteCurrency) {
        throw new Error("EXCHANGE_RATE_CURRENCIES_MUST_DIFFER");
      }
      if (baseCurrency.length < 3 || quoteCurrency.length < 3) {
        throw new Error("EXCHANGE_RATE_CURRENCY_INVALID");
      }

      const rate = normalizeRate(input.rate);
      const id = input.id?.trim() || createId();

      const result = await client.query<ExchangeRateRow>(
        `insert into exchange_rates (
           id, organization_id, base_currency, quote_currency, rate,
           effective_date, created_by_user_id
         ) values ($1, $2, $3, $4, $5::numeric, $6::date, $7)
         returning ${RATE_SELECT}`,
        [
          id,
          input.organizationId,
          baseCurrency,
          quoteCurrency,
          rate,
          input.effectiveDate,
          input.createdByUserId ?? null
        ]
      );

      const row = result.rows[0];
      if (!row) {
        throw new Error("EXCHANGE_RATE_INSERT_FAILED");
      }
      return mapRate(row);
    },

    async listApplicable(
      input: ListApplicableExchangeRatesInput
    ): Promise<ExchangeRateQuotation[]> {
      const fromCurrency = normalizeCurrency(input.fromCurrency);
      const toCurrency = normalizeCurrency(input.toCurrency);

      const result = await client.query<ExchangeRateRow>(
        `select ${RATE_SELECT}
         from exchange_rates
         where organization_id = $1
           and effective_date <= $2::date
           and (
             (base_currency = $3 and quote_currency = $4)
             or (base_currency = $4 and quote_currency = $3)
           )
         order by effective_date desc, created_at desc, id desc`,
        [input.organizationId, input.asOfDate, fromCurrency, toCurrency]
      );

      return result.rows.map(mapRate);
    },

    async getById(
      id: string,
      organizationId: string
    ): Promise<ExchangeRateQuotation | null> {
      const result = await client.query<ExchangeRateRow>(
        `select ${RATE_SELECT}
         from exchange_rates
         where id = $1 and organization_id = $2
         limit 1`,
        [id, organizationId]
      );
      return result.rows[0] ? mapRate(result.rows[0]) : null;
    },

    async listByOrganization(
      organizationId: string,
      limit = 50
    ): Promise<ExchangeRateQuotation[]> {
      const capped = Math.min(Math.max(1, Math.floor(limit)), 100);
      const result = await client.query<ExchangeRateRow>(
        `select ${RATE_SELECT}
         from exchange_rates
         where organization_id = $1
         order by effective_date desc, created_at desc, id desc
         limit $2`,
        [organizationId, capped]
      );
      return result.rows.map(mapRate);
    }
  };
}

export function createExchangeRateRepositoryFromEnv(
  env: DatabaseEnvSource = process.env
): ExchangeRateRepository {
  const envResult = readDatabaseEnv(env);
  if (!envResult.success) {
    throw new Error(envResult.error);
  }
  return createPostgresExchangeRateRepository(
    getSharedPool(envResult.data.connectionString)
  );
}

/** Build repo bound to an existing TX/client (e.g. allocate inside finance TX). */
export function createPostgresExchangeRateRepositoryOnClient(
  client: ExchangeRateQueryable | PoolClient
): ExchangeRateRepository {
  return createPostgresExchangeRateRepository(client);
}
