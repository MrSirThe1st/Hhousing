-- Explicit maintenance bypass allowlist for authorized test users.
-- Bypass skips the maintenance gate ONLY — never elevates RBAC, brand, reseller, or org isolation.
-- DO NOT APPLY without explicit Marc approval.

create table if not exists public.maintenance_bypass_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  note text,
  created_at timestamptz not null default now(),
  created_by_user_id uuid references auth.users(id) on delete set null
);

comment on table public.maintenance_bypass_users is
  'Users allowed through maintenance mode without platform_admin privileges. Does not grant extra permissions.';

create index if not exists idx_maintenance_bypass_users_created
  on public.maintenance_bypass_users (created_at desc);

alter table public.maintenance_bypass_users enable row level security;

-- Edge middleware (SSR client with user JWT) may only see the caller's own row.
drop policy if exists "maintenance_bypass_select_own" on public.maintenance_bypass_users;
create policy "maintenance_bypass_select_own"
  on public.maintenance_bypass_users
  for select
  to authenticated
  using (user_id = auth.uid());

-- No insert/update/delete for authenticated clients — server/service role only.
drop policy if exists "deny_maintenance_bypass_writes" on public.maintenance_bypass_users;
create policy "deny_maintenance_bypass_writes"
  on public.maintenance_bypass_users
  as restrictive
  for all
  to authenticated
  using (false)
  with check (false);
