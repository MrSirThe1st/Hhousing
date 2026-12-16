/**
 * Apply 0084_phase4b_reseller_onboarding.sql
 * DO NOT RUN without Marc approval.
 *
 *   node apps/web-manager/scripts/apply-phase4b-migration.mjs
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
    const match = line.match(/^\s*([\w.\-_]+)\s*=\s*(.*)?\s*$/);
    if (!match) continue;
    let value = match[2] || "";
    if (
      (value.startsWith('"') && value.endsWith('"'))
      || (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[match[1]]) process.env[match[1]] = value;
  }
}

loadEnvFile(path.join(root, ".env"));
loadEnvFile(path.join(root, "apps/web-manager/.env.local"));

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}

const fileName = "0084_phase4b_reseller_onboarding.sql";
const file = path.join(root, "db/migrations", fileName);
const sql = fs.readFileSync(file, "utf8");

const client = new pg.Client({
  connectionString: databaseUrl,
  ssl: { rejectUnauthorized: false }
});

await client.connect();
console.log(`Applying ${fileName} …`);

try {
  await client.query(sql);
  console.log(`OK ${fileName}`);

  const modes = await client.query(
    `select id, customer_registration_mode
     from resellers
     where id in ('reseller_nhood_synthetic', 'reseller_orbit_sibling_synthetic')
     order by id`
  );
  const hosts = await client.query(
    `select hostname, brand_id, reseller_id
     from brand_hosts
     where hostname in ('orbit.localhost', 'orbit-synthetic.vercel.app')
     order by hostname`
  );
  const pkg = await client.query(
    `select id, is_default, reseller_id, status
     from commercial_packages
     where id = 'pkg_nhood_core_pilot'`
  );
  const operating = await client.query(
    `select id, org_kind, brand_id, reseller_id
     from organizations
     where id = 'org_nhood_operating_synthetic'`
  );
  const sub = await client.query(
    `select id, status, package_id
     from organization_subscriptions
     where organization_id = 'org_nhood_operating_synthetic'`
  );
  const mem = await client.query(
    `select count(*)::int as memberships
     from organization_memberships
     where organization_id = 'org_nhood_operating_synthetic'`
  );
  const haraka = await client.query(
    `select
       count(*)::int as orgs,
       count(*) filter (where reseller_id is null)::int as reseller_null,
       count(*) filter (where org_kind = 'customer')::int as customer_kind,
       count(*) filter (where brand_id = 'brand_haraka' or brand_id is null)::int as haraka_or_unset
     from organizations`
  );
  const invitations = await client.query(
    `select to_regclass('public.reseller_customer_invitations') as table_name`
  );
  const finance = await client.query(
    `select count(*)::int as ledger_entries from finance_ledger_entries`
  );

  console.log("\n=== Post-apply verification ===");
  console.log("registration modes:", modes.rows);
  console.log("orbit hosts:", hosts.rows);
  console.log("default package:", pkg.rows[0] ?? null);
  console.log("operating org:", operating.rows[0] ?? null);
  console.log("operating subscription:", sub.rows[0] ?? null);
  console.log("operating memberships:", mem.rows[0]);
  console.log("org preservation:", haraka.rows[0]);
  console.log("invitations table:", invitations.rows[0]);
  console.log("finance_ledger_entries:", finance.rows[0]);
  console.log("\nPHASE4B_MIGRATE_OK");
} catch (error) {
  console.error("Migration failed:", error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
