/**
 * Reproduce the post-0090 tenant upload denial, then apply 0098 and check
 * tenant isolation on a disposable Postgres that stubs Supabase storage helpers.
 *
 * Refuses any connection string that points at Supabase.
 * Usage: STORAGE_POLICY_DATABASE_URL=postgres://... node scripts/verify-0098-storage-policies.mjs
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const databaseUrl = process.env.STORAGE_POLICY_DATABASE_URL ?? process.env.PHASE5_STORAGE_DATABASE_URL;
if (!databaseUrl) {
  console.error("STORAGE_POLICY_DATABASE_URL is required");
  process.exit(1);
}
if (/supabase\.co|pooler\.supabase/i.test(databaseUrl)) {
  console.error("Refusing to run storage policy checks against Supabase");
  process.exit(1);
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const tenantA = "11111111-1111-4111-8111-111111111111";
const tenantB = "22222222-2222-4222-8222-222222222222";
const operatorA = "33333333-3333-4333-8333-333333333333";
const inactiveTenant = "44444444-4444-4444-8444-444444444444";
const suspendedTenant = "55555555-5555-4555-8555-555555555555";
const tenantC = "66666666-6666-4666-8666-666666666666";
const suspendedAccount = "77777777-7777-4777-8777-777777777777";
const orgA = "org-a";
const orgB = "org-b";
const orgSuspended = "org-suspended";

const stub = `
create schema if not exists auth;
create schema if not exists storage;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin bypassrls;
  end if;
end $$;

create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;

create table if not exists public.organizations (
  id text primary key,
  status text not null default 'active'
);

create table if not exists public.organization_memberships (
  user_id text not null,
  organization_id text not null,
  role text not null default 'tenant',
  status text not null default 'active',
  primary key (user_id, organization_id)
);

create table if not exists public.platform_user_statuses (
  user_id uuid primary key,
  status text not null default 'active'
);

create or replace function public.user_org_ids()
returns setof text
language sql
stable
security definer
set search_path = public
as $$
  select membership.organization_id
  from public.organization_memberships membership
  join public.organizations organization
    on organization.id = membership.organization_id
  where membership.user_id = auth.uid()::text
    and membership.status = 'active'
    and membership.role = 'operator'
    and organization.status = 'active'
$$;

create table if not exists storage.buckets (
  id text primary key,
  name text,
  public boolean,
  file_size_limit bigint,
  allowed_mime_types text[]
);

create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text,
  name text,
  metadata jsonb default '{}'::jsonb
);

create or replace function storage.foldername(name text)
returns text[]
language plpgsql
immutable
as $$
declare
  _parts text[];
begin
  select string_to_array(name, '/') into _parts;
  return _parts[1:array_length(_parts, 1) - 1];
end
$$;

alter table storage.objects enable row level security;
alter table storage.objects force row level security;
grant usage on schema storage, public, auth to authenticated, service_role;
grant select, insert, update, delete on storage.objects to authenticated, service_role;
grant select on storage.buckets to authenticated, service_role;
`;

function migration(name) {
  return readFileSync(resolve(root, "db/migrations", name), "utf8");
}

async function asUser(client, userId, fn) {
  await client.query("begin");
  await client.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
  await client.query("set local role authenticated");
  try {
    const result = await fn();
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
}

function isRlsDenied(error) {
  return error && (error.code === "42501" || /row-level security/i.test(String(error.message)));
}

const client = new pg.Client({ connectionString: databaseUrl });
await client.connect();
const failures = [];
function check(name, condition) {
  if (!condition) {
    failures.push(name);
    console.error("FAIL", name);
  } else {
    console.log("PASS", name);
  }
}

async function deniedInsert(userId, path) {
  try {
    await asUser(client, userId, () => client.query(
      "insert into storage.objects (bucket_id, name) values ('maintenance-photos', $1)",
      [path]
    ));
    return false;
  } catch (error) {
    return isRlsDenied(error);
  }
}

try {
  await client.query(stub);
  await client.query(migration("0045_storage_maintenance_photos_bucket.sql"));
  await client.query(migration("0068_maintenance_photos_private_signed_access.sql"));
  await client.query(migration("0087_maintenance_photo_org_prefix.sql"));
  await client.query("delete from public.organization_memberships");
  await client.query("delete from public.organizations");
  await client.query("delete from public.platform_user_statuses");
  await client.query("delete from storage.objects");
  await client.query(
    `insert into public.organizations (id, status) values
     ($1, 'active'),
     ($2, 'active'),
     ($3, 'suspended')`,
    [orgA, orgB, orgSuspended]
  );
  await client.query(
    `insert into public.organization_memberships (user_id, organization_id, role, status) values
     ($1, $2, 'tenant', 'active'),
     ($3, $4, 'tenant', 'active'),
     ($5, $2, 'operator', 'active'),
     ($6, $2, 'tenant', 'inactive'),
     ($7, $8, 'tenant', 'active'),
     ($9, $2, 'tenant', 'active'),
     ($10, $2, 'tenant', 'active')`,
    [tenantA, orgA, tenantB, orgB, operatorA, inactiveTenant, suspendedTenant, orgSuspended, tenantC, suspendedAccount]
  );
  await client.query(
    "insert into public.platform_user_statuses (user_id, status) values ($1, 'suspended')",
    [suspendedAccount]
  );

  const tenantPath = `${orgA}/maintenance/${tenantA}/photo.jpg`;
  check(
    "post-0090 tenant cannot upload organization prefix",
    await deniedInsert(tenantA, tenantPath)
  );

  await client.query(migration("0098_maintenance_photo_tenant_org_prefix.sql"));

  const helper = await client.query("select pg_get_functiondef('public.user_org_ids()'::regprocedure) as def");
  check("user_org_ids remains operator-only", /membership\.role = 'operator'/.test(helper.rows[0].def));

  const tenantOrgs = await asUser(client, tenantA, () => client.query("select public.user_org_ids() as organization_id"));
  check("tenant JWT still receives no operator organization ids", tenantOrgs.rows.length === 0);

  await asUser(client, tenantA, () => client.query(
    "insert into storage.objects (bucket_id, name) values ('maintenance-photos', $1)",
    [tenantPath]
  ));
  check("active tenant can upload own organization prefix", true);

  const ownRead = await asUser(client, tenantA, () => client.query(
    "select name from storage.objects where bucket_id = 'maintenance-photos' and name = $1",
    [tenantPath]
  ));
  check("active tenant can read own organization prefix", ownRead.rows.length === 1);

  const otherRead = await asUser(client, tenantB, () => client.query(
    "select name from storage.objects where bucket_id = 'maintenance-photos' and name = $1",
    [tenantPath]
  ));
  check("other organization tenant cannot download the object", otherRead.rows.length === 0);

  check(
    "other organization tenant cannot upload into this organization",
    await deniedInsert(tenantB, `${orgA}/maintenance/${tenantB}/intrusion.jpg`)
  );
  check(
    "tenant cannot upload under another user id",
    await deniedInsert(tenantA, `${orgA}/maintenance/${tenantB}/not-self.jpg`)
  );

  const sameOrgRead = await asUser(client, tenantC, () => client.query(
    "select name from storage.objects where bucket_id = 'maintenance-photos' and name = $1",
    [tenantPath]
  ));
  check("same organization tenant cannot download another tenant folder", sameOrgRead.rows.length === 0);

  const sameOrgDelete = await asUser(client, tenantC, () => client.query(
    "delete from storage.objects where name = $1 returning name",
    [tenantPath]
  ));
  check("same organization tenant cannot delete another tenant folder", sameOrgDelete.rows.length === 0);

  let renameDenied = false;
  try {
    const renamed = await asUser(client, tenantA, () => client.query(
      "update storage.objects set name = $1 where name = $2 returning name",
      [`${orgA}/maintenance/${tenantC}/renamed.jpg`, tenantPath]
    ));
    renameDenied = renamed.rows.length === 0;
  } catch (error) {
    renameDenied = isRlsDenied(error);
  }
  check("tenant cannot rename an object into another user folder", renameDenied);
  check(
    "inactive tenant membership cannot upload",
    await deniedInsert(inactiveTenant, `${orgA}/maintenance/${inactiveTenant}/inactive.jpg`)
  );
  check(
    "tenant of a suspended organization cannot upload",
    await deniedInsert(suspendedTenant, `${orgSuspended}/maintenance/${suspendedTenant}/suspended.jpg`)
  );
  check(
    "suspended user cannot upload organization prefix",
    await deniedInsert(suspendedAccount, `${orgA}/maintenance/${suspendedAccount}/suspended-user.jpg`)
  );
  check(
    "legacy user prefix upload is denied",
    await deniedInsert(tenantA, `${tenantA}/legacy.jpg`)
  );
  check(
    "suspended user cannot upload legacy user prefix",
    await deniedInsert(suspendedAccount, `${suspendedAccount}/legacy.jpg`)
  );

  const operatorPath = `${orgA}/maintenance/${operatorA}/operator.jpg`;
  await asUser(client, operatorA, () => client.query(
    "insert into storage.objects (bucket_id, name) values ('maintenance-photos', $1)",
    [operatorPath]
  ));
  check("operator organization prefix upload still works", true);

  const deleted = await asUser(client, tenantA, () => client.query(
    "delete from storage.objects where name = $1 returning name",
    [tenantPath]
  ));
  check("tenant can delete own unused upload for retry cleanup", deleted.rows.length === 1);

  await asUser(client, tenantA, () => client.query(
    "insert into storage.objects (bucket_id, name) values ('maintenance-photos', $1)",
    [tenantPath]
  ));

  await client.query("begin");
  await client.query("set local role service_role");
  const serviceRead = await client.query(
    "select name from storage.objects where name = $1",
    [tenantPath]
  );
  await client.query("commit");
  check("service role can read the tenant object for signed URLs", serviceRead.rows.length === 1);

  const bucket = await client.query(
    "select public from storage.buckets where id = 'maintenance-photos'"
  );
  check("maintenance-photos bucket stays private", bucket.rows[0]?.public === false);
} finally {
  await client.end();
}

if (failures.length > 0) {
  console.error(`STORAGE_POLICY_FAIL ${failures.length}`);
  process.exit(1);
}
console.log("STORAGE_POLICY_OK");
