-- Platform-controlled organization verification and official-org billing guards.
-- Verification never grants permissions, entitlements, or administrative authority.
-- DO NOT APPLY without explicit approval.

alter table public.organizations
  add column if not exists verification_status text not null default 'unverified';

alter table public.organizations
  drop constraint if exists organizations_verification_status_check;

alter table public.organizations
  add constraint organizations_verification_status_check
  check (verification_status in ('unverified', 'verified'));

create or replace function public.protect_official_organization_status()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.org_kind in ('platform_operating', 'reseller_operating')
     and new.status = 'suspended'
     and old.status is distinct from 'suspended' then
    raise exception 'OFFICIAL_ORGANIZATION_PROTECTED';
  end if;
  return new;
end;
$$;

drop trigger if exists organizations_official_status_protect on public.organizations;
create trigger organizations_official_status_protect
  before update of status on public.organizations
  for each row
  execute function public.protect_official_organization_status();

create or replace function public.protect_official_organization_verification()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Runtime writes use the postgres role. Authenticated clients cannot assign verification.
  if new.verification_status is distinct from old.verification_status
     and current_user in ('authenticated', 'anon') then
    raise exception 'ORGANIZATION_VERIFICATION_PLATFORM_ONLY';
  end if;
  return new;
end;
$$;

drop trigger if exists organizations_verification_protect on public.organizations;
create trigger organizations_verification_protect
  before update of verification_status on public.organizations
  for each row
  execute function public.protect_official_organization_verification();

-- Reseller operating organizations keep entitlement architecture through an
-- internal complimentary full-Core package. This is not a customer commercial package.
insert into public.commercial_packages (
  id, reseller_id, code, name, description, status, is_default
)
select
  'pkg_official_core_' || organization.reseller_id,
  organization.reseller_id,
  'official_core',
  'Core interne',
  'Complimentary full Core for the official operating organization',
  'active',
  false
from public.organizations organization
where organization.org_kind = 'reseller_operating'
  and organization.reseller_id is not null
on conflict (reseller_id, code) do nothing;

insert into public.package_entitlements (package_id, module_key, enabled)
select package.id, module.module_key, true
from public.commercial_packages package
cross join (
  values
    ('portfolio'),
    ('occupants'),
    ('leases'),
    ('billing'),
    ('maintenance'),
    ('documents'),
    ('tasks_comms'),
    ('analytics_owner')
) as module(module_key)
where package.code = 'official_core'
on conflict (package_id, module_key) do update set enabled = true;

insert into public.organization_subscriptions (id, organization_id, package_id, status, starts_at)
select
  'sub_official_' || organization.id,
  organization.id,
  package.id,
  'active',
  now()
from public.organizations organization
join public.commercial_packages package
  on package.reseller_id = organization.reseller_id
 and package.code = 'official_core'
where organization.org_kind = 'reseller_operating'
  and organization.reseller_id is not null
on conflict (organization_id) do update set
  package_id = excluded.package_id,
  status = 'active';
