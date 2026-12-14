-- Phase 4 (NHO-10/13/14): brands, resellers, packages, subscriptions, provisioning.
-- DO NOT APPLY without explicit Marc approval (separate from architecture approval).
--
-- Backward compatible: existing organizations backfilled to Haraka brand, reseller_id NULL.
-- Synthetic Orbit/Nhood seed for pilot until real assets/domains are approved.
--
-- Rollback (destructive — only on non-prod with approval):
--   alter table organizations drop column if exists brand_id, drop column if exists reseller_id;
--   drop table if exists provisioning_requests, organization_subscriptions,
--     package_entitlements, commercial_packages, reseller_admins, brand_hosts,
--     resellers, brands cascade;

-- ---------------------------------------------------------------------------
-- Brands
-- ---------------------------------------------------------------------------
create table if not exists public.brands (
  id text primary key,
  slug text not null unique,
  display_name text not null,
  primary_color text not null default '#0063FE',
  logo_url text,
  logo_dark_url text,
  favicon_url text,
  support_email text,
  tawk_property_id text,
  tawk_widget_id text,
  resend_from_name text,
  resend_from_email text,
  app_base_url text,
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.brand_hosts (
  id text primary key,
  brand_id text not null references public.brands(id) on delete cascade,
  hostname text not null,
  environment text not null default 'production'
    check (environment in ('production', 'preview', 'development')),
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  constraint brand_hosts_hostname_lower unique (hostname)
);

create index if not exists idx_brand_hosts_brand on public.brand_hosts (brand_id);

-- ---------------------------------------------------------------------------
-- Resellers
-- ---------------------------------------------------------------------------
create table if not exists public.resellers (
  id text primary key,
  slug text not null unique,
  display_name text not null,
  brand_id text not null references public.brands(id),
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_resellers_brand on public.resellers (brand_id);

create table if not exists public.reseller_admins (
  user_id uuid not null references auth.users(id) on delete cascade,
  reseller_id text not null references public.resellers(id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  created_by_user_id uuid references auth.users(id) on delete set null,
  primary key (user_id, reseller_id)
);

create index if not exists idx_reseller_admins_reseller
  on public.reseller_admins (reseller_id)
  where status = 'active';

-- ---------------------------------------------------------------------------
-- Commercial packages + entitlements
-- ---------------------------------------------------------------------------
create table if not exists public.commercial_packages (
  id text primary key,
  reseller_id text references public.resellers(id) on delete cascade,
  code text not null,
  name text not null,
  description text,
  status text not null default 'active' check (status in ('active', 'retired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint commercial_packages_reseller_code unique (reseller_id, code)
);

create index if not exists idx_commercial_packages_reseller
  on public.commercial_packages (reseller_id);

create table if not exists public.package_entitlements (
  package_id text not null references public.commercial_packages(id) on delete cascade,
  module_key text not null,
  enabled boolean not null default true,
  primary key (package_id, module_key),
  constraint package_entitlements_module_key_check check (
    module_key in (
      'portfolio',
      'occupants',
      'leases',
      'billing',
      'maintenance',
      'documents',
      'tasks_comms',
      'analytics_owner'
    )
  )
);

-- ---------------------------------------------------------------------------
-- Organizations: brand + reseller association
-- ---------------------------------------------------------------------------
alter table public.organizations
  add column if not exists brand_id text references public.brands(id),
  add column if not exists reseller_id text references public.resellers(id);

create index if not exists idx_organizations_brand on public.organizations (brand_id);
create index if not exists idx_organizations_reseller on public.organizations (reseller_id);

-- ---------------------------------------------------------------------------
-- Subscriptions (commercial; distinct from organizations.status)
-- ---------------------------------------------------------------------------
create table if not exists public.organization_subscriptions (
  id text primary key,
  organization_id text not null unique references public.organizations(id) on delete cascade,
  package_id text not null references public.commercial_packages(id),
  status text not null default 'pending_activation'
    check (status in (
      'pending_activation',
      'active',
      'past_due',
      'suspended',
      'cancelled'
    )),
  starts_at timestamptz,
  ends_at timestamptz,
  updated_at timestamptz not null default now(),
  updated_by_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_organization_subscriptions_package
  on public.organization_subscriptions (package_id);
create index if not exists idx_organization_subscriptions_status
  on public.organization_subscriptions (status);

-- ---------------------------------------------------------------------------
-- Provisioning requests
-- ---------------------------------------------------------------------------
create table if not exists public.provisioning_requests (
  id text primary key,
  reseller_id text not null references public.resellers(id) on delete cascade,
  requested_by_user_id uuid not null references auth.users(id),
  organization_name text not null,
  package_id text not null references public.commercial_packages(id),
  contact_email text not null,
  contact_name text,
  admin_role text not null default 'property_manager'
    check (admin_role in ('property_manager', 'landlord')),
  notes text,
  status text not null default 'requested'
    check (status in (
      'requested',
      'approved_commercial',
      'provisioning',
      'activated',
      'rejected',
      'cancelled'
    )),
  organization_id text references public.organizations(id) on delete set null,
  idempotency_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  activated_at timestamptz,
  activated_by_user_id uuid references auth.users(id) on delete set null,
  constraint provisioning_requests_reseller_idempotency
    unique (reseller_id, idempotency_key)
);

create index if not exists idx_provisioning_requests_reseller_status
  on public.provisioning_requests (reseller_id, status);

-- ---------------------------------------------------------------------------
-- Integrity: org brand must match reseller brand when reseller_id set
-- ---------------------------------------------------------------------------
create or replace function public.enforce_organization_brand_reseller_consistency()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  reseller_brand_id text;
begin
  if new.reseller_id is null then
    return new;
  end if;

  select brand_id into reseller_brand_id
  from public.resellers
  where id = new.reseller_id;

  if reseller_brand_id is null then
    raise exception 'reseller_not_found';
  end if;

  if new.brand_id is distinct from reseller_brand_id then
    raise exception 'organization_brand_must_match_reseller_brand';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_organizations_brand_reseller on public.organizations;
create trigger trg_organizations_brand_reseller
  before insert or update of brand_id, reseller_id
  on public.organizations
  for each row
  execute function public.enforce_organization_brand_reseller_consistency();

-- Subscription package must belong to the organization's reseller (or template null only for non-reseller — blocked)
create or replace function public.enforce_subscription_package_reseller()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  org_reseller_id text;
  pkg_reseller_id text;
begin
  select reseller_id into org_reseller_id
  from public.organizations
  where id = new.organization_id;

  select reseller_id into pkg_reseller_id
  from public.commercial_packages
  where id = new.package_id;

  if org_reseller_id is null then
    raise exception 'haraka_direct_orgs_do_not_use_reseller_subscriptions';
  end if;

  if pkg_reseller_id is distinct from org_reseller_id then
    raise exception 'package_reseller_mismatch';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_organization_subscriptions_package on public.organization_subscriptions;
create trigger trg_organization_subscriptions_package
  before insert or update of organization_id, package_id
  on public.organization_subscriptions
  for each row
  execute function public.enforce_subscription_package_reseller();

-- Prevent hard-delete of packages with active/past_due/pending subscriptions
create or replace function public.prevent_package_delete_with_subscribers()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if exists (
    select 1
    from public.organization_subscriptions
    where package_id = old.id
      and status in ('pending_activation', 'active', 'past_due', 'suspended')
  ) then
    raise exception 'package_has_active_dependencies';
  end if;
  return old;
end;
$$;

drop trigger if exists trg_commercial_packages_delete_guard on public.commercial_packages;
create trigger trg_commercial_packages_delete_guard
  before delete on public.commercial_packages
  for each row
  execute function public.prevent_package_delete_with_subscribers();

-- ---------------------------------------------------------------------------
-- Seed: Haraka + synthetic Orbit / Nhood
-- ---------------------------------------------------------------------------
insert into public.brands (
  id, slug, display_name, primary_color, support_email,
  tawk_property_id, tawk_widget_id, resend_from_name, app_base_url, status
) values
  (
    'brand_haraka',
    'haraka',
    'Haraka Property',
    '#0063FE',
    'tickets@haraka.p.tawk.email',
    '6a732b3e2502921d483ec339',
    '1jvgcml3v',
    'Haraka Property',
    'https://www.harakaproperty.com',
    'active'
  ),
  (
    'brand_orbit_synthetic',
    'orbit-synthetic',
    'Orbit (Synthetic)',
    '#0F766E',
    'support-orbit-synthetic@example.invalid',
    null,
    null,
    'Orbit Synthetic',
    'http://localhost:3010',
    'active'
  )
on conflict (id) do nothing;

insert into public.brand_hosts (id, brand_id, hostname, environment, is_primary) values
  ('bh_haraka_www', 'brand_haraka', 'www.harakaproperty.com', 'production', true),
  ('bh_haraka_apex', 'brand_haraka', 'harakaproperty.com', 'production', false),
  ('bh_haraka_localhost', 'brand_haraka', 'localhost', 'development', false),
  ('bh_haraka_127', 'brand_haraka', '127.0.0.1', 'development', false),
  ('bh_orbit_synth_local', 'brand_orbit_synthetic', 'orbit.localhost', 'development', true),
  ('bh_orbit_synth_preview', 'brand_orbit_synthetic', 'orbit-synthetic.vercel.app', 'preview', false)
on conflict (hostname) do nothing;

insert into public.resellers (id, slug, display_name, brand_id, status) values
  (
    'reseller_nhood_synthetic',
    'nhood-synthetic',
    'Nhood (Synthetic)',
    'brand_orbit_synthetic',
    'active'
  )
on conflict (id) do nothing;

insert into public.commercial_packages (id, reseller_id, code, name, description, status) values
  (
    'pkg_nhood_core_pilot',
    'reseller_nhood_synthetic',
    'core_pilot',
    'Core Pilot',
    'Core modules 01/02/03/04/07/10/18/20 for white-label pilot',
    'active'
  )
on conflict (id) do nothing;

insert into public.package_entitlements (package_id, module_key, enabled) values
  ('pkg_nhood_core_pilot', 'portfolio', true),
  ('pkg_nhood_core_pilot', 'occupants', true),
  ('pkg_nhood_core_pilot', 'leases', true),
  ('pkg_nhood_core_pilot', 'billing', true),
  ('pkg_nhood_core_pilot', 'maintenance', true),
  ('pkg_nhood_core_pilot', 'documents', true),
  ('pkg_nhood_core_pilot', 'tasks_comms', true),
  ('pkg_nhood_core_pilot', 'analytics_owner', true)
on conflict (package_id, module_key) do nothing;

-- Backfill existing organizations to Haraka direct
update public.organizations
set brand_id = 'brand_haraka',
    reseller_id = null
where brand_id is null;

alter table public.organizations
  alter column brand_id set not null;

alter table public.organizations
  alter column brand_id set default 'brand_haraka';

-- ---------------------------------------------------------------------------
-- RLS: deny Data API; server pg continues to bypass
-- ---------------------------------------------------------------------------
alter table if exists public.brands enable row level security;
alter table if exists public.brand_hosts enable row level security;
alter table if exists public.resellers enable row level security;
alter table if exists public.reseller_admins enable row level security;
alter table if exists public.commercial_packages enable row level security;
alter table if exists public.package_entitlements enable row level security;
alter table if exists public.organization_subscriptions enable row level security;
alter table if exists public.provisioning_requests enable row level security;

drop policy if exists "deny_all_brands" on public.brands;
create policy "deny_all_brands" on public.brands
  as restrictive for all to public using (false) with check (false);

drop policy if exists "deny_all_brand_hosts" on public.brand_hosts;
create policy "deny_all_brand_hosts" on public.brand_hosts
  as restrictive for all to public using (false) with check (false);

drop policy if exists "deny_all_resellers" on public.resellers;
create policy "deny_all_resellers" on public.resellers
  as restrictive for all to public using (false) with check (false);

-- Middleware / SSR detect reseller admin via user JWT (mirror platform_admins).
-- Writes stay denied (no insert/update/delete policies for authenticated).
drop policy if exists "deny_all_reseller_admins" on public.reseller_admins;
drop policy if exists "users_read_own_reseller_admin" on public.reseller_admins;
create policy "users_read_own_reseller_admin" on public.reseller_admins
  as permissive for select to authenticated
  using (user_id = auth.uid() and status = 'active');

drop policy if exists "deny_all_commercial_packages" on public.commercial_packages;
create policy "deny_all_commercial_packages" on public.commercial_packages
  as restrictive for all to public using (false) with check (false);

drop policy if exists "deny_all_package_entitlements" on public.package_entitlements;
create policy "deny_all_package_entitlements" on public.package_entitlements
  as restrictive for all to public using (false) with check (false);

drop policy if exists "deny_all_organization_subscriptions" on public.organization_subscriptions;
create policy "deny_all_organization_subscriptions" on public.organization_subscriptions
  as restrictive for all to public using (false) with check (false);

drop policy if exists "deny_all_provisioning_requests" on public.provisioning_requests;
create policy "deny_all_provisioning_requests" on public.provisioning_requests
  as restrictive for all to public using (false) with check (false);
