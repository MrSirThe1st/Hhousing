/**
 * Apply 0083_maintenance_bypass_users.sql
 * DO NOT RUN without Marc approval.
 *
 *   node apps/web-manager/scripts/apply-maintenance-bypass-migration.mjs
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

const file = path.join(root, "db/migrations/0083_maintenance_bypass_users.sql");
const sql = fs.readFileSync(file, "utf8");

const client = new pg.Client({
  connectionString: databaseUrl,
  ssl: { rejectUnauthorized: false }
});

await client.connect();
console.log("Applying 0083_maintenance_bypass_users.sql …");
await client.query(sql);
const check = await client.query(
  `select to_regclass('public.maintenance_bypass_users') as name`
);
console.log("OK", check.rows[0]);
await client.end();
