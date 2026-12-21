/**
 * Fill login-capable gaps for the role test matrix and sync maintenance_bypass_users.
 *
 * - Does NOT wipe or reseed portfolio data.
 * - Repairs orphan seed landlord memberships by reattaching new auth users.
 * - Creates only missing @seed.demo accounts (password: DemoSeed123!).
 * - Syncs maintenance_bypass_users from docs/testing/role-test-accounts.json
 *   (excludes platform_admins — they already bypass).
 *
 * Usage (repo root, Marc-approved production writes):
 *   node apps/web-manager/scripts/sync-role-test-accounts.mjs
 *   node apps/web-manager/scripts/sync-role-test-accounts.mjs --dry-run
 *
 * Requires: DATABASE_URL, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import pg from "pg";
import { createClient } from "@supabase/supabase-js";
import { SEED_PASSWORD } from "./seed-demo/config.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "../../..");
const dryRun = process.argv.includes("--dry-run");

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
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!databaseUrl || !supabaseUrl || !serviceRoleKey) {
  console.error("DATABASE_URL, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY required");
  process.exit(1);
}

const matrix = JSON.parse(
  fs.readFileSync(path.join(root, "docs/testing/role-test-accounts.json"), "utf8")
);

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false }
});

const client = new pg.Client({
  connectionString: databaseUrl,
  ssl: { rejectUnauthorized: false }
});

async function findUserByEmail(email) {
  const result = await client.query(
    `select id::text as id, email from auth.users where lower(email) = lower($1) limit 1`,
    [email]
  );
  return result.rows[0] ?? null;
}

async function ensureAuthUser(email, fullName) {
  const existing = await findUserByEmail(email);
  if (existing) {
    if (!dryRun) {
      await supabase.auth.admin.updateUserById(existing.id, {
        password: SEED_PASSWORD,
        email_confirm: true,
        user_metadata: { full_name: fullName, seed: true, role_test: true }
      });
    }
    return { id: existing.id, email, created: false };
  }
  if (dryRun) {
    console.log(`[dry-run] would create auth user ${email}`);
    return { id: null, email, created: true };
  }
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password: SEED_PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: fullName, seed: true, role_test: true }
  });
  if (error) throw new Error(`createUser ${email}: ${error.message}`);
  return { id: data.user.id, email, created: true };
}

async function reattachOrphanLandlord({ email, organizationId, fullName }) {
  const user = await ensureAuthUser(email, fullName);
  if (!user.id) return user;

  const orphan = await client.query(
    `select om.user_id
     from organization_memberships om
     left join auth.users u on u.id::text = om.user_id
     where om.organization_id = $1
       and om.role = 'operator'
       and om.status = 'active'
       and u.id is null
     order by om.user_id
     limit 1`,
    [organizationId]
  );

  if (orphan.rows[0]) {
    const oldId = orphan.rows[0].user_id;
    if (dryRun) {
      console.log(`[dry-run] would reattach landlord ${email} → ${organizationId} (was ${oldId})`);
      return user;
    }
    await client.query(
      `update organization_memberships
       set user_id = $1
       where organization_id = $2 and user_id = $3 and role = 'operator'`,
      [user.id, organizationId, oldId]
    );
    console.log(`Reattached landlord ${email} on ${organizationId} (was ${oldId})`);
    return user;
  }

  const existingMembership = await client.query(
    `select 1 from organization_memberships
     where organization_id = $1 and user_id = $2 and role = 'operator' limit 1`,
    [organizationId, user.id]
  );
  if (existingMembership.rows[0]) {
    console.log(`Landlord membership already OK: ${email} → ${organizationId}`);
    return user;
  }

  if (dryRun) {
    console.log(`[dry-run] would insert landlord membership ${email} → ${organizationId}`);
    return user;
  }

  const id = `seed_mem_${email.split("@")[0].replace(/[^a-z0-9]/gi, "_")}`;
  await client.query(
    `insert into organization_memberships
       (id, organization_id, user_id, role, status, can_own_properties, created_at)
     values ($1, $2, $3, 'operator', 'active', true, now())
     on conflict (organization_id, user_id) do update
       set role = 'operator', status = 'active', can_own_properties = true`,
    [id, organizationId, user.id]
  );
  console.log(`Inserted landlord membership ${email} → ${organizationId}`);
  return user;
}

async function ensurePlatformAdmin(email) {
  const user = await ensureAuthUser(email, "Platform Admin Seed");
  if (!user.id) return user;
  if (dryRun) {
    console.log(`[dry-run] would grant platform_admin ${email}`);
    return user;
  }
  await client.query(
    `insert into platform_admins (user_id, status, created_at, created_by_user_id)
     values ($1::uuid, 'active', now(), null)
     on conflict (user_id) do update set status = 'active'`,
    [user.id]
  );
  console.log(`platform_admin OK: ${email}`);
  return user;
}

async function ensureResellerAdmin(email, resellerId) {
  const user = await ensureAuthUser(email, "Reseller Admin Seed");
  if (!user.id) return user;
  if (dryRun) {
    console.log(`[dry-run] would grant reseller_admin ${email} → ${resellerId}`);
    return user;
  }
  await client.query(
    `insert into reseller_admins (user_id, reseller_id, status, created_at, created_by_user_id)
     values ($1::uuid, $2, 'active', now(), null)
     on conflict (user_id, reseller_id) do update set status = 'active'`,
    [user.id, resellerId]
  );
  console.log(`reseller_admin OK: ${email} → ${resellerId}`);
  return user;
}

async function ensureOwnerPortal({ email, organizationId, ownerId, fullName }) {
  const user = await ensureAuthUser(email, fullName);
  if (!user.id) return user;

  const existing = await client.query(
    `select id from owner_portal_accesses
     where organization_id = $1 and lower(email) = lower($2) limit 1`,
    [organizationId, email]
  );

  if (dryRun) {
    console.log(`[dry-run] would ensure owner portal ${email} → ${ownerId}`);
    return user;
  }

  if (existing.rows[0]) {
    await client.query(
      `update owner_portal_accesses
       set user_id = $1, status = 'active', email = $2
       where id = $3`,
      [user.id, email, existing.rows[0].id]
    );
  } else {
    const id = `seed_opa_${email.split("@")[0].replace(/[^a-z0-9]/gi, "_")}`;
    await client.query(
      `insert into owner_portal_accesses
         (id, owner_id, organization_id, user_id, email, status, invited_by_user_id, created_at)
       values ($1, $2, $3, $4, $5, 'active', null, now())`,
      [id, ownerId, organizationId, user.id, email]
    );
  }
  console.log(`owner_portal OK: ${email} → ${ownerId}`);
  return user;
}

async function syncBypassAllowlist(emails) {
  const table = await client.query(
    `select to_regclass('public.maintenance_bypass_users') as name`
  );
  if (!table.rows[0]?.name) {
    throw new Error("maintenance_bypass_users missing — apply migration 0083 first");
  }

  const desired = [];
  for (const email of emails) {
    const user = await findUserByEmail(email);
    if (!user) {
      console.warn(`SKIP bypass (no auth user): ${email}`);
      continue;
    }
    // Platform admins already bypass; keep them off the allowlist to avoid confusion.
    const pa = await client.query(
      `select 1 from platform_admins where user_id = $1::uuid and status = 'active' limit 1`,
      [user.id]
    );
    if (pa.rows[0]) {
      console.log(`SKIP bypass (platform_admin): ${email}`);
      continue;
    }
    desired.push({ id: user.id, email });
  }

  if (dryRun) {
    console.log(`[dry-run] would sync ${desired.length} bypass users`);
    for (const row of desired) console.log(`  - ${row.email}`);
    return;
  }

  await client.query("begin");
  try {
    await client.query(`delete from maintenance_bypass_users`);
    for (const row of desired) {
      await client.query(
        `insert into maintenance_bypass_users (user_id, note, created_at)
         values ($1::uuid, $2, now())`,
        [row.id, `role-test:${row.email}`]
      );
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  }

  console.log(`Synced ${desired.length} maintenance_bypass_users`);
}

async function main() {
  await client.connect();
  console.log(dryRun ? "DRY RUN" : "APPLYING role test account sync");

  // Gap fills
  await ensurePlatformAdmin("admin2@seed.demo");

  await reattachOrphanLandlord({
    email: "landlord2@seed.demo",
    organizationId: "seed_org_02",
    fullName: "Seed Landlord Two"
  });
  await reattachOrphanLandlord({
    email: "landlord3@seed.demo",
    organizationId: "seed_org_03",
    fullName: "Seed Landlord Three"
  });

  // Ensure existing seed operators still loginable with known password
  for (const email of [
    "landlord1@seed.demo",
    "pm1@seed.demo",
    "pm2@seed.demo",
    "admin@seed.demo",
    "tenant1@seed.demo",
    "tenant2@seed.demo",
    "tenant3@seed.demo",
    "owner1@seed.demo",
    "owner2@seed.demo"
  ]) {
    await ensureAuthUser(email, email.split("@")[0]);
  }

  await ensureOwnerPortal({
    email: "owner3@seed.demo",
    organizationId: "seed_org_03",
    ownerId: "seed_own_0015",
    fullName: "Dominique Fernandez"
  });

  await ensureResellerAdmin("reseller3@seed.demo", "reseller_nhood_synthetic");

  const bypassEmails = new Set();
  for (const [role, accounts] of Object.entries(matrix.roles)) {
    if (role === "platform_admin") continue;
    for (const account of accounts) {
      bypassEmails.add(account.email.toLowerCase());
    }
  }

  await syncBypassAllowlist([...bypassEmails].sort());

  const count = await client.query(
    `select count(*)::int as n from maintenance_bypass_users`
  );
  console.log(`bypass rows: ${count.rows[0]?.n ?? 0}`);
  await client.end();
  console.log("DONE");
}

main().catch(async (error) => {
  console.error(error);
  try {
    await client.end();
  } catch {
    // ignore
  }
  process.exit(1);
});
