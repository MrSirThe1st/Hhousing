-- Platform maintenance mode (global + per-brand).
-- Runtime toggles via platform admin UI / API — no redeploy required.
-- DO NOT APPLY without explicit Marc approval.

-- ---------------------------------------------------------------------------
-- Global singleton
-- ---------------------------------------------------------------------------
create table if not exists public.platform_runtime_settings (
  id text primary key default 'default',
  global_maintenance_enabled boolean not null default false,
  global_maintenance_message_fr text,
  updated_at timestamptz not null default now(),
  updated_by_user_id uuid references auth.users(id) on delete set null,
  constraint platform_runtime_settings_singleton check (id = 'default')
);

insert into public.platform_runtime_settings (id)
values ('default')
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Brand-scoped flags
-- ---------------------------------------------------------------------------
alter table public.brands
  add column if not exists maintenance_enabled boolean not null default false;

alter table public.brands
  add column if not exists maintenance_message_fr text;

comment on column public.brands.maintenance_enabled is
  'When true (or global maintenance is on), non–platform-admin visitors of this brand see maintenance chrome.';

-- ---------------------------------------------------------------------------
-- Public read views for Edge middleware (Supabase SSR client).
-- Underlying tables stay deny-by-default for Data API writes.
-- ---------------------------------------------------------------------------
create or replace view public.public_maintenance_global
with (security_invoker = false) as
select
  id,
  global_maintenance_enabled,
  global_maintenance_message_fr,
  updated_at
from public.platform_runtime_settings
where id = 'default';

create or replace view public.public_brand_maintenance
with (security_invoker = false) as
select
  b.id as brand_id,
  b.slug,
  b.display_name,
  b.primary_color,
  b.logo_url,
  b.support_email,
  b.maintenance_enabled,
  b.maintenance_message_fr,
  b.status as brand_status,
  h.hostname
from public.brands b
join public.brand_hosts h on h.brand_id = b.id;

grant select on public.public_maintenance_global to anon, authenticated;
grant select on public.public_brand_maintenance to anon, authenticated;

alter table if exists public.platform_runtime_settings enable row level security;

drop policy if exists "deny_all_platform_runtime_settings" on public.platform_runtime_settings;
create policy "deny_all_platform_runtime_settings" on public.platform_runtime_settings
  as restrictive for all to public
  using (false)
  with check (false);

-- Server Postgres (direct / service) bypasses RLS for admin writes.
