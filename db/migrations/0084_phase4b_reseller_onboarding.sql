-- Phase 4B: reseller attribution, registration policies, customer invitations, operating orgs.
-- DO NOT APPLY without explicit Marc approval.
-- Extends 0080; additive only.

-- ---------------------------------------------------------------------------
-- Brand / host attribution
-- ---------------------------------------------------------------------------
alter table public.brands
  add column if not exists primary_reseller_id text references public.resellers(id);

alter table public.brand_hosts
  add column if not exists reseller_id text references public.resellers(id);

create index if not exists idx_brand_hosts_reseller
  on public.brand_hosts (reseller_id)
  where reseller_id is not null;

-- ---------------------------------------------------------------------------
-- Registration policy + default package
-- ---------------------------------------------------------------------------
alter table public.resellers
  add column if not exists customer_registration_mode text not null default 'invitation_only';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'resellers_customer_registration_mode_check'
  ) then
    alter table public.resellers
      add constraint resellers_customer_registration_mode_check
      check (customer_registration_mode in ('public', 'invitation_only', 'both'));
  end if;
end $$;

alter table public.commercial_packages
  add column if not exists is_default boolean not null default false;

create unique index if not exists commercial_packages_one_default_per_reseller
  on public.commercial_packages (reseller_id)
  where is_default = true and reseller_id is not null;

-- ---------------------------------------------------------------------------
-- Organization kind (customer vs reseller operating workspace)
-- ---------------------------------------------------------------------------
alter table public.organizations
  add column if not exists org_kind text not null default 'customer';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'organizations_org_kind_check'
  ) then
    alter table public.organizations
      add constraint organizations_org_kind_check
      check (org_kind in ('customer', 'reseller_operating'));
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Provisioning request source
-- ---------------------------------------------------------------------------
alter table public.provisioning_requests
  add column if not exists source text not null default 'manual';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'provisioning_requests_source_check'
  ) then
    alter table public.provisioning_requests
      add constraint provisioning_requests_source_check
      check (source in ('manual', 'invite', 'public_registration'));
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Reseller customer activation invitations
-- ---------------------------------------------------------------------------
create table if not exists public.reseller_customer_invitations (
  id text primary key,
  reseller_id text not null references public.resellers(id) on delete cascade,
  brand_id text not null references public.brands(id),
  package_id text not null references public.commercial_packages(id),
  organization_name text not null,
  contact_email text not null,
  contact_name text,
  admin_role text not null default 'property_manager'
    check (admin_role in ('property_manager', 'landlord')),
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  revoked_at timestamptz,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'expired', 'revoked')),
  organization_id text references public.organizations(id) on delete set null,
  provisioning_request_id text references public.provisioning_requests(id) on delete set null,
  created_by_user_id uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_reseller_customer_invitations_reseller_status
  on public.reseller_customer_invitations (reseller_id, status);

create index if not exists idx_reseller_customer_invitations_email
  on public.reseller_customer_invitations (reseller_id, lower(contact_email));

alter table public.reseller_customer_invitations enable row level security;

drop policy if exists "deny_all_reseller_customer_invitations" on public.reseller_customer_invitations;
create policy "deny_all_reseller_customer_invitations"
  on public.reseller_customer_invitations
  as restrictive for all to public
  using (false)
  with check (false);

-- ---------------------------------------------------------------------------
-- Seed: Nhood synthetic policy, host attribution, default package, operating org
-- ---------------------------------------------------------------------------
update public.resellers
set customer_registration_mode = 'both',
    updated_at = now()
where id = 'reseller_nhood_synthetic';

update public.resellers
set customer_registration_mode = 'invitation_only',
    updated_at = now()
where id = 'reseller_orbit_sibling_synthetic';

update public.brands
set primary_reseller_id = 'reseller_nhood_synthetic',
    updated_at = now()
where id = 'brand_orbit_synthetic'
  and primary_reseller_id is null;

update public.brand_hosts
set reseller_id = 'reseller_nhood_synthetic'
where hostname in (
    'orbit.localhost',
    'orbit-synthetic.vercel.app',
    'orbit-demo.harakaproperty.com'
  )
  and reseller_id is null;

update public.commercial_packages
set is_default = true,
    updated_at = now()
where id = 'pkg_nhood_core_pilot';

insert into public.organizations (
  id, name, brand_id, reseller_id, org_kind, status, contact_email, platform_experience
)
values (
  'org_nhood_operating_synthetic',
  'Nhood Operating (Synthetic)',
  'brand_orbit_synthetic',
  'reseller_nhood_synthetic',
  'reseller_operating',
  'active',
  null,
  'entreprise'
)
on conflict (id) do update
  set org_kind = 'reseller_operating',
      brand_id = excluded.brand_id,
      reseller_id = excluded.reseller_id;

-- Operating org needs an active subscription for operator access (fail-closed otherwise).
insert into public.organization_subscriptions (
  id, organization_id, package_id, status, starts_at
)
values (
  'sub_nhood_operating_synthetic',
  'org_nhood_operating_synthetic',
  'pkg_nhood_core_pilot',
  'active',
  now()
)
on conflict (organization_id) do nothing;

-- Explicit dual-hat membership for active Nhood reseller admins only (not customer orgs).
-- Reseller admins do not auto-join customer organizations; this is the partner PM workspace.
insert into public.organization_memberships (
  id, organization_id, user_id, role, status, can_own_properties
)
select
  'mem_nhood_operating_' || ra.user_id,
  'org_nhood_operating_synthetic',
  ra.user_id,
  'property_manager',
  'active',
  true
from public.reseller_admins ra
where ra.reseller_id = 'reseller_nhood_synthetic'
  and ra.status = 'active'
on conflict (organization_id, user_id) do nothing;
