#!/usr/bin/env node
/**
 * Deterministic UAT reset/seed.
 *
 * Default: dry-run, no writes.
 * Execute only with: --execute --confirm-live-synthetic-reset
 */

process.env.TZ = "UTC";

import pg from "pg";
import { createClient } from "@supabase/supabase-js";
import { requireEnv } from "./env.mjs";
import {
  assertPreserveUnchanged,
  cleanupOperationalData,
  cleanupStorage,
  readOperationalCounts,
  readPreserveSnapshot
} from "./cleanup.mjs";
import { seedOperationalShell } from "./seed-ops.mjs";
import { reconcileUatBooks } from "./reconcile.mjs";
import { AS_OF, ORGS } from "./dataset.mjs";

const execute = process.argv.includes("--execute");
const confirmed = process.argv.includes("--confirm-live-synthetic-reset");

async function main() {
  const env = requireEnv();
  const pool = new pg.Pool({
    connectionString: env.databaseUrl,
    ssl: { rejectUnauthorized: false }
  });
  const client = await pool.connect();
  const supabase = createClient(env.supabaseUrl, env.serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  try {
    const preserve = await readPreserveSnapshot(client);
    const operational = await readOperationalCounts(client);
    const uatPresent = await client.query(
      `select id from organizations where id = $1`,
      [ORGS.gestion.id]
    );
    const uatComplete = uatPresent.rowCount > 0
      && operational.organizations === 5
      && operational.properties === 5;

    console.log("UAT_RESET_DRY_RUN");
    console.log(JSON.stringify({
      asOf: AS_OF,
      preserve,
      operational,
      uatAlreadyPresent: uatPresent.rowCount > 0,
      uatComplete
    }, null, 2));

    if (!preserve.global_maintenance_enabled) {
      throw new Error("Refusing to continue: global maintenance is off.");
    }
    if (!execute) {
      console.log("No writes performed. Re-run with --execute --confirm-live-synthetic-reset after approval.");
      return;
    }
    if (!confirmed) {
      throw new Error("Live reset requires --confirm-live-synthetic-reset.");
    }
    if (uatComplete) {
      const existing = await reconcileUatBooks(client);
      if (existing.failures.length === 0) {
        throw new Error("UAT dataset already present. Refusing to duplicate.");
      }
      console.log("UAT_RESET_INCOMPLETE_RESEED");
    }

    console.log("UAT_RESET_CLEANUP_START");
    await cleanupOperationalData(client);
    const deletedObjects = await cleanupStorage(client, supabase);
    const afterCleanup = await readPreserveSnapshot(client);
    assertPreserveUnchanged(preserve, afterCleanup);
    const leftover = await readOperationalCounts(client);
    if (leftover.properties !== 0 || leftover.finance_ledger_entries !== 0 || leftover.organizations !== 2) {
      throw new Error(`Cleanup incomplete: ${JSON.stringify(leftover)}`);
    }
    console.log(`UAT_RESET_CLEANUP_OK storage_deleted=${deletedObjects}`);

    console.log("UAT_RESET_SEED_OPS_START");
    const { users } = await seedOperationalShell(client, supabase);
    const { seedFinance } = await import("./seed-finance.ts");
    console.log("UAT_RESET_SEED_FINANCE_START");
    await seedFinance(pool, users);

    const afterSeed = await readPreserveSnapshot(client);
    assertPreserveUnchanged(preserve, afterSeed);
    const reconciliation = await reconcileUatBooks(client);
    console.log(JSON.stringify(reconciliation, null, 2));
    if (reconciliation.failures.length > 0) {
      throw new Error(`Reconciliation failed:\n${reconciliation.failures.join("\n")}`);
    }
    if (
      reconciliation.portfolio.organizations !== 5
      || reconciliation.portfolio.properties !== 5
      || reconciliation.portfolio.units !== 26
      || reconciliation.portfolio.maintenance !== true
    ) {
      throw new Error(`Unexpected post-seed portfolio: ${JSON.stringify(reconciliation.portfolio)}`);
    }
    console.log("UAT_RESET_OK");
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : error);
  process.exit(1);
});
