#!/usr/bin/env node
/**
 * Ordered Phase 1 Storage migration runner.
 * Applies 0069 → 0067 → 0068 (or a subset via CLI args).
 * Usage:
 *   node apps/web-manager/scripts/apply-ordered-storage-migrations.mjs
 *   node apps/web-manager/scripts/apply-ordered-storage-migrations.mjs 0069
 *   node apps/web-manager/scripts/apply-ordered-storage-migrations.mjs 0069 0067 0068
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
  "0069_public_media_bucket.sql",
  "0067_documents_bucket_private_signed_access.sql",
  "0068_maintenance_photos_private_signed_access.sql"
];

const requested = process.argv.slice(2);
const files =
  requested.length === 0
    ? ORDERED
    : ORDERED.filter((name) => requested.some((token) => name.startsWith(token)));

if (files.length === 0) {
  console.error("No matching migrations. Allowed prefixes: 0069, 0067, 0068");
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

  const buckets = await client.query(
    `select id, public from storage.buckets
     where id in ('documents','maintenance-photos','public-media')
     order by id`
  );
  console.log("\nPost-apply bucket state:");
  for (const row of buckets.rows) {
    console.log(`  ${row.id}: public=${row.public}`);
  }
} finally {
  await client.end();
}
