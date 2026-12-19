/**
 * Apply 0083 then 0088 on a disposable Postgres and check bypass RLS.
 *
 * Refuses any connection string that points at Supabase.
 * Usage: PHASE5_BYPASS_DATABASE_URL=postgres://... node scripts/verify-0088-bypass-policies.mjs
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const databaseUrl = process.env.PHASE5_BYPASS_DATABASE_URL;
if (!databaseUrl) {
  console.error("PHASE5_BYPASS_DATABASE_URL is required");
  process.exit(1);
}
if (/supabase\.co|pooler\.supabase/i.test(databaseUrl)) {
  console.error("Refusing to run bypass policy checks against Supabase");
  process.exit(1);
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const userA = "11111111-1111-4111-8111-111111111111";
const userB = "22222222-2222-4222-8222-222222222222";

const stub = `
create schema if not exists auth;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
end $$;

create table if not exists auth.users (
  id uuid primary key
);

create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

grant usage on schema public, auth to authenticated, anon;
`;

function migration(name) {
  return readFileSync(resolve(root, "db/migrations", name), "utf8");
}

async function asRole(client, role, userId, fn) {
  await client.query("begin");
  if (userId) {
    await client.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
  }
  await client.query(`set local role ${role}`);
  try {
    const result = await fn();
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
}

function isDenied(error) {
  return error && (error.code === "42501" || /row-level security|permission denied/i.test(String(error.message)));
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
  await client.query("drop table if exists public.maintenance_bypass_users");
  await client.query(stub);
  await client.query(
    `insert into auth.users (id) values ($1), ($2) on conflict do nothing`,
    [userA, userB]
  );
  await client.query(migration("0083_maintenance_bypass_users.sql"));
  await client.query(
    `grant select, insert, update, delete on public.maintenance_bypass_users to authenticated, anon`
  );
  await client.query(
    `insert into public.maintenance_bypass_users (user_id, note) values ($1, 'user-a'), ($2, 'user-b')`,
    [userA, userB]
  );

  const hiddenBefore = await asRole(client, "authenticated", userA, () =>
    client.query("select user_id from public.maintenance_bypass_users")
  );
  check("0083 restrictive FOR ALL hides the caller's own row", hiddenBefore.rows.length === 0);

  await client.query(migration("0088_maintenance_bypass_select_own.sql"));

  const policies = await client.query(
    `select pol.polname, pol.polpermissive, pol.polcmd
     from pg_policy pol
     join pg_class c on c.oid = pol.polrelid
     join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relname = 'maintenance_bypass_users'
     order by pol.polname`
  );
  const names = policies.rows.map((row) => row.polname);
  check("blanket FOR ALL deny policy is gone", !names.includes("deny_maintenance_bypass_writes"));
  check("select own and write denies are present", [
    "maintenance_bypass_select_own",
    "deny_maintenance_bypass_insert",
    "deny_maintenance_bypass_update",
    "deny_maintenance_bypass_delete"
  ].every((name) => names.includes(name)));
  check("no policy grants insert to authenticated", policies.rows.every((row) => row.polcmd !== "a" || row.polpermissive === false));

  const own = await asRole(client, "authenticated", userA, () =>
    client.query("select user_id::text as user_id, note from public.maintenance_bypass_users")
  );
  check("authenticated user reads only their own bypass row", own.rows.length === 1 && own.rows[0].user_id === userA);

  const other = await asRole(client, "authenticated", userB, () =>
    client.query("select user_id::text as user_id from public.maintenance_bypass_users where user_id = $1", [userA])
  );
  check("another user cannot read the first user's bypass row", other.rows.length === 0);

  const missing = await asRole(client, "authenticated", "33333333-3333-4333-8333-333333333333", () =>
    client.query("select user_id from public.maintenance_bypass_users")
  );
  check("a user with no bypass row sees none", missing.rows.length === 0);

  let anonRows = -1;
  try {
    const anon = await asRole(client, "anon", null, () =>
      client.query("select user_id from public.maintenance_bypass_users")
    );
    anonRows = anon.rows.length;
  } catch (error) {
    anonRows = isDenied(error) ? 0 : -1;
  }
  check("anonymous caller cannot read bypass rows", anonRows === 0);

  let insertDenied = false;
  try {
    await asRole(client, "authenticated", userA, () =>
      client.query(
        "insert into public.maintenance_bypass_users (user_id, note) values ($1, 'self-grant')",
        ["33333333-3333-4333-8333-333333333333"]
      )
    );
  } catch (error) {
    insertDenied = isDenied(error);
  }
  check("authenticated user cannot insert a bypass row", insertDenied);

  const updated = await asRole(client, "authenticated", userA, () =>
    client.query("update public.maintenance_bypass_users set note = 'changed' where user_id = $1 returning user_id", [userA])
  );
  check("authenticated user cannot update a bypass row", updated.rows.length === 0);

  const deleted = await asRole(client, "authenticated", userA, () =>
    client.query("delete from public.maintenance_bypass_users where user_id = $1 returning user_id", [userA])
  );
  check("authenticated user cannot delete a bypass row", deleted.rows.length === 0);

  const ownerStillManages = await client.query(
    "update public.maintenance_bypass_users set note = 'managed' where user_id = $1 returning note",
    [userA]
  );
  check("table owner can still manage the allowlist", ownerStillManages.rows[0]?.note === "managed");

  const remaining = await client.query("select count(*)::int as count from public.maintenance_bypass_users");
  check("denied writes left both allowlist rows in place", remaining.rows[0].count === 2);
} finally {
  await client.end();
}

if (failures.length > 0) {
  console.error(`BYPASS_POLICY_FAIL ${failures.length}`);
  process.exit(1);
}
console.log("BYPASS_POLICY_OK");
