/**
 * Apply migrations 0001–0093 on a disposable local Postgres 15+ cluster and
 * assert Phase 6B integrity. Refuses any hosted/Supabase URL.
 *
 * Usage:
 *   PHASE6B_ISOLATED_DATABASE_URL=postgres://127.0.0.1:54331/hhousing_phase6b \
 *     node apps/web-manager/scripts/verify-phase6b-migrations.mjs
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const databaseUrl = process.env.PHASE6B_ISOLATED_DATABASE_URL;
if (!databaseUrl) {
  console.error("PHASE6B_ISOLATED_DATABASE_URL is required");
  process.exit(1);
}
if (/supabase\.co|pooler\.supabase|limhbsmlftgiaqxpoxkf/i.test(databaseUrl)) {
  console.error("Refusing to run Phase 6B migration checks against a hosted database");
  process.exit(1);
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const migrationsDir = resolve(root, "db/migrations");

const stub = `
create schema if not exists auth;
create schema if not exists storage;
create schema if not exists extensions;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'supabase_admin') then
    create role supabase_admin nologin;
  end if;
end $$;

create table if not exists auth.users (
  id uuid primary key,
  email text
);

create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

create or replace function auth.role()
returns text
language sql
stable
as $$
  select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'authenticated')
$$;

create table if not exists storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[],
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id),
  name text,
  owner uuid,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  last_accessed_at timestamptz default now(),
  metadata jsonb
);

alter table storage.objects enable row level security;

create or replace function storage.foldername(name text)
returns text[]
language sql
immutable
as $$
  select string_to_array(name, '/')
$$;

grant usage on schema public, auth, storage to authenticated, anon, service_role;
grant select, insert, update, delete on storage.objects to authenticated, anon, service_role;
grant select on storage.buckets to authenticated, anon, service_role;
`;

function migrationFiles() {
  return readdirSync(migrationsDir)
    .filter((name) => /^\d{4}_.+\.sql$/.test(name))
    .sort();
}

const client = new pg.Client({ connectionString: databaseUrl });
await client.connect();

const failures = [];
function check(name, condition, detail = "") {
  if (!condition) {
    failures.push(`${name}${detail ? `: ${detail}` : ""}`);
  }
}

async function applySql(label, sql) {
  try {
    await client.query(sql);
  } catch (error) {
    throw new Error(`${label}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

try {
  await applySql("stub", stub);

  for (const name of migrationFiles()) {
    if (name > "0088_zzzz.sql") {
      break;
    }
    const sql = readFileSync(resolve(migrationsDir, name), "utf8");
    await applySql(name, sql);
  }

  const landlordId = "11111111-1111-4111-8111-111111111111";
  const pmId = "22222222-2222-4222-8222-222222222222";
  const otherPmId = "33333333-3333-4333-8333-333333333333";
  const tenantId = "44444444-4444-4444-8444-444444444444";
  const resellerAdminId = "55555555-5555-4555-8555-555555555555";
  const platformAdminId = "66666666-6666-4666-8666-666666666666";

  await client.query(
    `insert into auth.users (id, email) values
      ($1, 'landlord@example.test'),
      ($2, 'pm@example.test'),
      ($3, 'pm2@example.test'),
      ($4, 'tenant@example.test'),
      ($5, 'reseller@example.test'),
      ($6, 'admin@example.test')`,
    [landlordId, pmId, otherPmId, tenantId, resellerAdminId, platformAdminId]
  );

  await client.query(`
    insert into organizations (id, name, status, brand_id, reseller_id, org_kind)
    values
      ('org_unique_landlord', 'Unique landlord', 'active', 'brand_haraka', null, 'customer'),
      ('org_unique_pm', 'Unique PM', 'active', 'brand_haraka', null, 'customer'),
      ('org_nhood_operating_synthetic', 'Nhood Operating (Synthetic)', 'active', 'brand_orbit_synthetic', 'reseller_nhood_synthetic', 'reseller_operating')
    on conflict (id) do update set org_kind = excluded.org_kind
  `);

  await client.query(
    `insert into organization_memberships (id, organization_id, user_id, role, status, can_own_properties)
     values
       ('mem_unique_landlord', 'org_unique_landlord', $1, 'landlord', 'active', true),
       ('mem_unique_landlord_pm', 'org_unique_landlord', $2, 'property_manager', 'active', false),
       ('mem_unique_pm', 'org_unique_pm', $2, 'property_manager', 'active', false),
       ('mem_tenant', 'org_unique_landlord', $3, 'tenant', 'active', false),
       ('mem_inactive_op', 'org_unique_pm', $1, 'property_manager', 'inactive', false)`,
    [landlordId, pmId, tenantId]
  );

  await client.query(
    `insert into platform_admins (user_id, status) values ($1::uuid, 'active')
     on conflict (user_id) do update set status = 'active'`,
    [platformAdminId]
  );
  await client.query(
    `insert into reseller_admins (user_id, reseller_id, status)
     values ($1::uuid, 'reseller_nhood_synthetic', 'active')
     on conflict (user_id, reseller_id) do update set status = 'active'`,
    [resellerAdminId]
  );

  for (const name of [
    "0089_operator_rls_active_memberships.sql",
    "0090_unified_operator_and_principal.sql",
    "0091_official_organizations_and_principals.sql",
    "0092_organization_verification_and_internal_billing.sql",
    "0093_workspace_brand_scope_views.sql"
  ]) {
    await client.query("begin");
    try {
      await client.query(readFileSync(resolve(migrationsDir, name), "utf8"));
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw new Error(`${name}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  const roles = await client.query(
    `select distinct role from organization_memberships order by role`
  );
  check(
    "legacy roles rewritten",
    roles.rows.every((row) => row.role === "operator" || row.role === "tenant"),
    JSON.stringify(roles.rows)
  );

  const landlordPrincipal = await client.query(
    `select principal_user_id from organizations where id = 'org_unique_landlord'`
  );
  check("unique landlord becomes principal", landlordPrincipal.rows[0]?.principal_user_id === landlordId);

  const pmPrincipal = await client.query(
    `select principal_user_id from organizations where id = 'org_unique_pm'`
  );
  check("unique remaining operator-equivalent becomes principal", pmPrincipal.rows[0]?.principal_user_id === pmId);

  const nhoodPrincipal = await client.query(
    `select principal_user_id, org_kind from organizations where id = 'org_nhood_operating_synthetic'`
  );
  check("reseller operating principal stays nullable until designation", nhoodPrincipal.rows[0]?.principal_user_id == null);
  check("nhood operating org reused", nhoodPrincipal.rows[0]?.org_kind === "reseller_operating");

  const officialCore = await client.query(
    `select package.code, subscription.status
     from organization_subscriptions subscription
     join commercial_packages package on package.id = subscription.package_id
     where subscription.organization_id = 'org_nhood_operating_synthetic'`
  );
  check("reseller operating org moved to official_core", officialCore.rows[0]?.code === "official_core");

  const customerOfficialCore = await client.query(
    `select subscription.organization_id
     from organization_subscriptions subscription
     join commercial_packages package on package.id = subscription.package_id
     join organizations organization on organization.id = subscription.organization_id
     where package.code = 'official_core'
       and organization.org_kind = 'customer'`
  );
  check("official_core is not assigned to customer organizations", customerOfficialCore.rows.length === 0);

  const customerPrincipals = await client.query(
    `select id from organizations
     where coalesce(org_kind, 'customer') = 'customer'
       and principal_user_id is null`
  );
  check("customer organizations require a principal", customerPrincipals.rows.length === 0);

  const uniqueIndexes = await client.query(
    `select indexname from pg_indexes
     where tablename in ('organizations', 'platform_admins', 'reseller_admins')
       and indexname in (
         'organizations_one_platform_operating_uidx',
         'organizations_one_reseller_operating_uidx',
         'platform_admins_one_principal_uidx',
         'reseller_admins_one_principal_per_reseller_uidx'
       )`
  );
  check("official organization and principal uniqueness indexes exist", uniqueIndexes.rows.length === 4);

  const adminIndependence = await client.query(
    `select admin.user_id
     from platform_admins admin
     left join organization_memberships membership
       on membership.user_id = admin.user_id::text
     where admin.user_id = $1::uuid
       and membership.id is not null`,
    [platformAdminId]
  );
  check("platform administrator assignment does not create an operational membership", adminIndependence.rows.length === 0);

  await client.query("begin");
  await client.query("select set_config('request.jwt.claim.sub', $1, true)", [landlordId]);
  await client.query("set local role authenticated");
  const landlordOrgs = await client.query(`select public.user_org_ids() as organization_id`);
  await client.query("commit");
  check(
    "active operator JWT sees own org",
    landlordOrgs.rows.some((row) => row.organization_id === "org_unique_landlord")
  );

  await client.query("begin");
  await client.query("select set_config('request.jwt.claim.sub', $1, true)", [tenantId]);
  await client.query("set local role authenticated");
  const tenantOrgs = await client.query(`select public.user_org_ids() as organization_id`);
  await client.query("commit");
  check("tenant JWT cannot read operator org ids", tenantOrgs.rows.length === 0);

  await client.query(
    `update organization_memberships set status = 'inactive' where id = 'mem_unique_landlord_pm'`
  );
  await client.query("begin");
  await client.query("select set_config('request.jwt.claim.sub', $1, true)", [pmId]);
  await client.query("set local role authenticated");
  const inactiveOperatorOrgs = await client.query(`select public.user_org_ids() as organization_id`);
  await client.query("commit");
  check(
    "inactive operator membership is excluded from user_org_ids",
    !inactiveOperatorOrgs.rows.some((row) => row.organization_id === "org_unique_landlord")
  );
  await client.query(
    `update organization_memberships set status = 'active' where id = 'mem_unique_landlord_pm'`
  );

  let principalDeleteBlocked = false;
  try {
    await client.query(`delete from organization_memberships where id = 'mem_unique_landlord'`);
  } catch (error) {
    principalDeleteBlocked = /ORGANIZATION_PRINCIPAL_PROTECTED/.test(String(error.message));
  }
  check("principal membership delete blocked", principalDeleteBlocked);

  let landlordRoleRejected = false;
  try {
    await client.query(
      `insert into organization_memberships (id, organization_id, user_id, role, status, can_own_properties)
       values ('mem_legacy_role', 'org_unique_pm', $1, 'landlord', 'active', false)`,
      [platformAdminId]
    );
  } catch (error) {
    landlordRoleRejected = /organization_memberships_role_check/.test(String(error.message));
  }
  check("obsolete landlord membership role is rejected", landlordRoleRejected);

  let officialSuspendBlocked = false;
  try {
    await client.query(
      `update organizations set status = 'suspended' where id = 'org_nhood_operating_synthetic'`
    );
  } catch (error) {
    officialSuspendBlocked = /OFFICIAL_ORGANIZATION_PROTECTED/.test(String(error.message));
  }
  check("official organization suspend blocked", officialSuspendBlocked);

  await client.query("begin");
  await client.query("set local role authenticated");
  let verificationBlocked = false;
  try {
    await client.query(
      `update organizations set verification_status = 'verified' where id = 'org_unique_landlord'`
    );
  } catch (error) {
    verificationBlocked = /ORGANIZATION_VERIFICATION_PLATFORM_ONLY|permission denied|row-level security/i.test(
      String(error.message)
    );
  }
  await client.query("rollback");
  check("authenticated clients cannot assign verification", verificationBlocked);

  const migrationSql = readFileSync(resolve(migrationsDir, "0090_unified_operator_and_principal.sql"), "utf8");
  check(
    "0090 principal backfill does not guess from created_at",
    !/order by\s+created_at/i.test(migrationSql)
  );
} catch (error) {
  failures.push(error instanceof Error ? error.message : String(error));
}

await client.end();

async function verifyAmbiguousPrincipalAbort() {
  const ambiguousUrl = databaseUrl.replace(/\/[^/?]+(\?|$)/, "/hhousing_phase6b_ambiguous$1");
  const adminUrl = databaseUrl.replace(/\/[^/?]+(\?|$)/, "/postgres$1");
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query("drop database if exists hhousing_phase6b_ambiguous");
  await admin.query("create database hhousing_phase6b_ambiguous");
  await admin.end();

  const ambiguous = new pg.Client({ connectionString: ambiguousUrl });
  await ambiguous.connect();
  try {
    await ambiguous.query(stub);
    for (const name of migrationFiles()) {
      if (name > "0088_zzzz.sql") {
        break;
      }
      await ambiguous.query(readFileSync(resolve(migrationsDir, name), "utf8"));
    }

    const firstPm = "77777777-7777-4777-8777-777777777777";
    const secondPm = "88888888-8888-4888-8888-888888888888";
    await ambiguous.query(
      `insert into auth.users (id, email) values ($1, 'amb1@example.test'), ($2, 'amb2@example.test')`,
      [firstPm, secondPm]
    );
    await ambiguous.query(`
      insert into organizations (id, name, status, brand_id, reseller_id, org_kind)
      values ('org_ambiguous', 'Ambiguous', 'active', 'brand_haraka', null, 'customer')
    `);
    await ambiguous.query(
      `insert into organization_memberships (id, organization_id, user_id, role, status, can_own_properties)
       values
         ('mem_amb_1', 'org_ambiguous', $1, 'property_manager', 'active', false),
         ('mem_amb_2', 'org_ambiguous', $2, 'property_manager', 'active', false)`,
      [firstPm, secondPm]
    );

    await ambiguous.query("begin");
    await ambiguous.query(readFileSync(resolve(migrationsDir, "0089_operator_rls_active_memberships.sql"), "utf8"));
    await ambiguous.query("commit");

    let aborted = false;
    await ambiguous.query("begin");
    try {
      await ambiguous.query(readFileSync(resolve(migrationsDir, "0090_unified_operator_and_principal.sql"), "utf8"));
      await ambiguous.query("commit");
    } catch (error) {
      await ambiguous.query("rollback");
      aborted = /ORGANIZATION_PRINCIPAL_BACKFILL_AMBIGUOUS/.test(String(error.message));
    }
    check("ambiguous principals abort 0090 instead of guessing", aborted);

    const leftover = await ambiguous.query(
      `select distinct role from organization_memberships where organization_id = 'org_ambiguous'`
    );
    check(
      "ambiguous abort leaves pre-0090 membership roles unchanged",
      leftover.rows.every((row) => row.role === "property_manager"),
      JSON.stringify(leftover.rows)
    );
  } finally {
    await ambiguous.end();
  }
}

try {
  await verifyAmbiguousPrincipalAbort();
} catch (error) {
  failures.push(error instanceof Error ? error.message : String(error));
}

if (failures.length > 0) {
  console.error("PHASE6B_MIGRATION_CHECK_FAILED");
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

console.log("PHASE6B_MIGRATION_CHECK_OK");
