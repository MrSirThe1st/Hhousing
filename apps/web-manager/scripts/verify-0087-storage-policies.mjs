/**
 * Apply 0045, 0068, and 0087 on a disposable Postgres that stubs Supabase
 * storage helpers, then check upload, download, and cross-organization denial.
 *
 * Refuses any connection string that points at Supabase.
 * Usage: PHASE5_STORAGE_DATABASE_URL=postgres://... node scripts/verify-0087-storage-policies.mjs
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const databaseUrl = process.env.PHASE5_STORAGE_DATABASE_URL;
if (!databaseUrl) {
  console.error("PHASE5_STORAGE_DATABASE_URL is required");
  process.exit(1);
}
if (/supabase\.co|pooler\.supabase/i.test(databaseUrl)) {
  console.error("Refusing to run storage policy checks against Supabase");
  process.exit(1);
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const userA = "11111111-1111-4111-8111-111111111111";
const userB = "22222222-2222-4222-8222-222222222222";
const orgA = "org-a";
const orgB = "org-b";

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

create table if not exists public.organization_memberships (
  user_id text not null,
  organization_id text not null,
  role text not null default 'tenant',
  primary key (user_id, organization_id)
);

create or replace function public.user_org_ids()
returns setof text
language sql
stable
security definer
set search_path = public
as $$
  select organization_id
  from public.organization_memberships
  where user_id = auth.uid()::text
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

try {
  await client.query(stub);
  await client.query(migration("0045_storage_maintenance_photos_bucket.sql"));
  await client.query(migration("0068_maintenance_photos_private_signed_access.sql"));
  await client.query(migration("0087_maintenance_photo_org_prefix.sql"));
  await client.query("delete from public.organization_memberships");
  await client.query("delete from storage.objects");
  await client.query(
    `insert into public.organization_memberships (user_id, organization_id, role) values
     ($1, $2, 'tenant'),
     ($3, $4, 'tenant')`,
    [userA, orgA, userB, orgB]
  );

  const policies = await client.query(
    `select pol.polname
     from pg_policy pol
     join pg_class cls on cls.oid = pol.polrelid
     join pg_namespace nsp on nsp.oid = cls.relnamespace
     where nsp.nspname = 'storage' and cls.relname = 'objects'
       and pol.polname like 'maintenance_photos_%'`
  );
  const names = policies.rows.map((row) => row.polname).sort();
  check("0087 policies installed", [
    "maintenance_photos_delete_org_prefix",
    "maintenance_photos_insert_org_prefix",
    "maintenance_photos_select_org_prefix",
    "maintenance_photos_update_org_prefix"
  ].every((name) => names.includes(name)));

  const ownPath = `${orgA}/maintenance/${userA}/photo.jpg`;
  await asUser(client, userA, () => client.query(
    "insert into storage.objects (bucket_id, name) values ('maintenance-photos', $1)",
    [ownPath]
  ));
  check("member can upload organization prefix", true);

  const ownRead = await asUser(client, userA, () => client.query(
    "select name from storage.objects where bucket_id = 'maintenance-photos' and name = $1",
    [ownPath]
  ));
  check("member can download own organization prefix", ownRead.rows.length === 1);

  const updated = await asUser(client, userA, () => client.query(
    "update storage.objects set metadata = '{\"checked\":true}'::jsonb where name = $1 returning name",
    [ownPath]
  ));
  check("member can update own organization prefix", updated.rows.length === 1);

  const otherRead = await asUser(client, userB, () => client.query(
    "select name from storage.objects where bucket_id = 'maintenance-photos' and name = $1",
    [ownPath]
  ));
  check("other organization cannot download the object", otherRead.rows.length === 0);

  let crossInsertDenied = false;
  try {
    await asUser(client, userB, () => client.query(
      "insert into storage.objects (bucket_id, name) values ('maintenance-photos', $1)",
      [`${orgA}/maintenance/${userB}/intrusion.jpg`]
    ));
  } catch (error) {
    crossInsertDenied = isRlsDenied(error);
  }
  check("other organization cannot upload into this organization", crossInsertDenied);

  let otherUserSegmentDenied = false;
  try {
    await asUser(client, userA, () => client.query(
      "insert into storage.objects (bucket_id, name) values ('maintenance-photos', $1)",
      [`${orgA}/maintenance/${userB}/not-self.jpg`]
    ));
  } catch (error) {
    otherUserSegmentDenied = isRlsDenied(error);
  }
  check("member cannot upload under another user id", otherUserSegmentDenied);

  const legacyPath = `${userA}/legacy.jpg`;
  await asUser(client, userA, () => client.query(
    "insert into storage.objects (bucket_id, name) values ('maintenance-photos', $1)",
    [legacyPath]
  ));
  const legacyRead = await asUser(client, userA, () => client.query(
    "select name from storage.objects where name = $1",
    [legacyPath]
  ));
  check("legacy user prefix remains readable by its owner", legacyRead.rows.length === 1);
  const legacyCross = await asUser(client, userB, () => client.query(
    "select name from storage.objects where name = $1",
    [legacyPath]
  ));
  check("legacy user prefix is hidden from another user", legacyCross.rows.length === 0);

  await client.query("begin");
  await client.query("set local role service_role");
  const serviceRead = await client.query(
    "select name from storage.objects where name = $1",
    [ownPath]
  );
  await client.query("commit");
  check("service role can read the organization prefix for signed URLs", serviceRead.rows.length === 1);
} finally {
  await client.end();
}

if (failures.length > 0) {
  console.error(`STORAGE_POLICY_FAIL ${failures.length}`);
  process.exit(1);
}
console.log("STORAGE_POLICY_OK");
