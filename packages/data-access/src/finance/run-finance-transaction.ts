import type { Pool, PoolClient, QueryResultRow } from "pg";
import { getSharedPool } from "../pg-pool";
import { readDatabaseEnv, type DatabaseEnvSource } from "../database/database-env";

export interface FinanceTransactionClient {
  query<Row extends QueryResultRow>(
    text: string,
    values?: readonly unknown[]
  ): Promise<{ rows: Row[]; rowCount?: number | null }>;
}

/**
 * Runs callback inside a single pooled connection transaction.
 * Use for ops write + ledger post atomicity.
 */
export async function runFinanceTransaction<T>(
  pool: Pool,
  callback: (client: FinanceTransactionClient & PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    // Transaction-pooler backends can inherit a leaked read-only default.
    // Finance writes must not fail closed on that inherited session state.
    await client.query("set transaction read write");
    const result = await callback(client);
    await client.query("commit");
    return result;
  } catch (error) {
    try {
      await client.query("rollback");
    } catch {
      // ignore rollback errors
    }
    throw error;
  } finally {
    client.release();
  }
}

export function getSharedPoolFromEnv(env: DatabaseEnvSource): Pool {
  const envResult = readDatabaseEnv(env);
  if (!envResult.success) {
    throw new Error(envResult.error);
  }
  return getSharedPool(envResult.data.connectionString);
}

export async function runFinanceTransactionFromEnv<T>(
  env: DatabaseEnvSource,
  callback: (client: FinanceTransactionClient & PoolClient) => Promise<T>
): Promise<T> {
  return runFinanceTransaction(getSharedPoolFromEnv(env), callback);
}
