-- Fix maintenance bypass visibility. Prepared for project limhbsmlftgiaqxpoxkf
-- after isolated verification.
--
-- 0083 created maintenance_bypass_select_own so an authenticated user can read
-- their own allowlist row. It also created deny_maintenance_bypass_writes as a
-- restrictive FOR ALL policy with USING (false). In Postgres, FOR ALL includes
-- SELECT, and a restrictive policy is combined with AND. The deny policy
-- therefore hides every row, including the caller's own, and the maintenance
-- gate never sees a bypass user.
--
-- This migration keeps select-own and replaces the blanket deny with restrictive
-- insert, update, and delete policies. Authenticated clients still cannot create,
-- modify, or delete allowlist rows. The table owner and roles that bypass RLS
-- (the existing sync path) keep managing the allowlist. Bypass still does not
-- change organization membership, entitlements, or platform admin status.
--
-- Rollback:
--   drop policy if exists "deny_maintenance_bypass_insert" on public.maintenance_bypass_users;
--   drop policy if exists "deny_maintenance_bypass_update" on public.maintenance_bypass_users;
--   drop policy if exists "deny_maintenance_bypass_delete" on public.maintenance_bypass_users;
--   recreate deny_maintenance_bypass_writes from 0083 only if the gate must close again.

drop policy if exists "deny_maintenance_bypass_writes" on public.maintenance_bypass_users;

drop policy if exists "maintenance_bypass_select_own" on public.maintenance_bypass_users;
create policy "maintenance_bypass_select_own"
  on public.maintenance_bypass_users
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "deny_maintenance_bypass_insert" on public.maintenance_bypass_users;
create policy "deny_maintenance_bypass_insert"
  on public.maintenance_bypass_users
  as restrictive
  for insert
  to authenticated
  with check (false);

drop policy if exists "deny_maintenance_bypass_update" on public.maintenance_bypass_users;
create policy "deny_maintenance_bypass_update"
  on public.maintenance_bypass_users
  as restrictive
  for update
  to authenticated
  using (false)
  with check (false);

drop policy if exists "deny_maintenance_bypass_delete" on public.maintenance_bypass_users;
create policy "deny_maintenance_bypass_delete"
  on public.maintenance_bypass_users
  as restrictive
  for delete
  to authenticated
  using (false);
