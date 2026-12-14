#!/usr/bin/env node
/**
 * Phase 4 brand/reseller + documents Storage write scoping.
 * Applies 0080 → 0081 in order.
 *
 * Usage:
 *   node apps/web-manager/scripts/apply-phase4-brand-migrations.mjs
 *   node apps/web-manager/scripts/apply-phase4-brand-migrations.mjs 0080
 *   node apps/web-manager/scripts/apply-phase4-brand-migrations.mjs 0080 0081
 *
 * DO NOT RUN without Marc approval.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "../../..");

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, "utf8").split("\n")) {
    const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (!match) continue;
    let value = match[2] ?? "";
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[match[1]]) {
      process.env[match[1]] = value;
    }
  }
}

loadEnvFile(path.join(root, ".env"));
loadEnvFile(path.join(root, "apps/web-manager/.env.local"));

const ORDERED = [
  "0080_brands_resellers_packages.sql",
  "0081_documents_storage_org_scoped_writes.sql"
];

const requested = process.argv.slice(2);
const files =
  requested.length === 0
    ? ORDERED
    : ORDERED.filter((name) => requested.some((token) => name.startsWith(token)));

if (files.length === 0) {
  console.error("No matching migrations. Allowed prefixes: 0080, 0081");
  process.exit(1);
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const client = new pg.Client({
  connectionString: databaseUrl,
  ssl: { rejectUnauthorized: false }
});

await client.connect();
console.log("Connected. Applying in order:", files.join(" → "));

try {
  for (const file of files) {
    const fullPath = path.join(root, "db/migrations", file);
    const sql = fs.readFileSync(fullPath, "utf8");
    console.log(`\n=== Applying ${file} ===`);
    await client.query(sql);
    console.log(`OK ${file}`);
  }

  const brands = await client.query(
    `select id, slug, status from brands order by slug`
  );
  const hosts = await client.query(
    `select hostname, brand_id, environment from brand_hosts order by hostname`
  );
  const orgs = await client.query(
    `select
       count(*)::int as orgs,
       count(*) filter (where brand_id = 'brand_haraka')::int as haraka_brand,
       count(*) filter (where reseller_id is null)::int as direct,
       count(*) filter (where reseller_id is not null)::int as reseller
     from organizations`
  );
  const docs = await client.query(
    `select policyname, cmd
     from pg_policies
     where schemaname = 'storage'
       and tablename = 'objects'
       and policyname like 'documents%'
     order by 1`
  );

  console.log("\n=== Post-apply verification ===");
  console.log("brands:", brands.rows);
  console.log("hosts:", hosts.rows);
  console.log("orgs:", orgs.rows[0]);
  console.log("documents policies:", docs.rows);
  console.log("\nPHASE4_MIGRATE_OK");
} catch (error) {
  console.error("Migration failed:", error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
