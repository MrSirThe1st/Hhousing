-- Unified operator membership and persisted organization principal.
-- Pre-launch synthetic data: obsolete landlord / property_manager membership roles are replaced.
-- DO NOT APPLY without explicit approval.
--
-- One-time principal backfill (runtime never infers ownership from created_at):
--   1. If the organization has exactly one active landlord membership, that user is principal.
--   2. Else if the organization has exactly one active operator-equivalent membership, that user is principal.
--   3. Ambiguous customer organizations abort the migration instead of guessing from created_at.
--   4. reseller_operating organizations are left without a backfilled principal. Official ownership
--      is assigned later by explicit principal designation.

alter table public.organizations
  add column if not exists principal_user_id text;

-- Backfill before role rewrite so landlord labels remain available.
update public.organizations organization
set principal_user_id = chosen.user_id
from (
  select membership.organization_id, membership.user_id
  from public.organization_memberships membership
  where membership.status = 'active'
    and membership.role = 'landlord'
    and (
      select count(*)
      from public.organization_memberships other
      where other.organization_id = membership.organization_id
        and other.status = 'active'
        and other.role = 'landlord'
    ) = 1
) chosen
where chosen.organization_id = organization.id
  and organization.principal_user_id is null
  and coalesce(organization.org_kind, 'customer') <> 'reseller_operating';

update public.organizations organization
set principal_user_id = chosen.user_id
from (
  select membership.organization_id, membership.user_id
  from public.organization_memberships membership
  where membership.status = 'active'
    and membership.role in ('landlord', 'property_manager')
    and (
      select count(*)
      from public.organization_memberships other
      where other.organization_id = membership.organization_id
        and other.status = 'active'
        and other.role in ('landlord', 'property_manager')
    ) = 1
) chosen
where chosen.organization_id = organization.id
  and organization.principal_user_id is null
  and coalesce(organization.org_kind, 'customer') <> 'reseller_operating';

do $$
begin
  if exists (
    select 1
    from public.organizations organization
    where organization.principal_user_id is null
      and coalesce(organization.org_kind, 'customer') <> 'reseller_operating'
      and exists (
        select 1
        from public.organization_memberships membership
        where membership.organization_id = organization.id
          and membership.status = 'active'
          and membership.role in ('landlord', 'property_manager')
      )
  ) then
    raise exception 'ORGANIZATION_PRINCIPAL_BACKFILL_AMBIGUOUS';
  end if;
end $$;

-- Drop obsolete checks before rewriting roles. The previous constraints do not allow operator.
alter table public.organization_memberships
  drop constraint if exists organization_memberships_role_check;

update public.organization_memberships
set role = 'operator'
where role in ('landlord', 'property_manager', 'platform_admin');

alter table public.organization_memberships
  add constraint organization_memberships_role_check
  check (role in ('tenant', 'operator'));

alter table public.team_member_invitations
  drop constraint if exists team_member_invitations_role_check;

update public.team_member_invitations
set role = 'operator'
where role = 'property_manager';

alter table public.team_member_invitations
  add constraint team_member_invitations_role_check
  check (role in ('operator'));

alter table public.provisioning_requests
  drop constraint if exists provisioning_requests_admin_role_check;

update public.provisioning_requests
set admin_role = 'operator'
where admin_role in ('landlord', 'property_manager');

alter table public.provisioning_requests
  add constraint provisioning_requests_admin_role_check
  check (admin_role in ('operator'));

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'reseller_customer_invitations'
  ) then
    alter table public.reseller_customer_invitations
      drop constraint if exists reseller_customer_invitations_admin_role_check;
    update public.reseller_customer_invitations
    set admin_role = 'operator'
    where admin_role in ('landlord', 'property_manager');
    alter table public.reseller_customer_invitations
      add constraint reseller_customer_invitations_admin_role_check
      check (admin_role in ('operator'));
  end if;
end $$;

do $$
begin
  if exists (
    select 1
    from public.organizations
    where principal_user_id is null
      and coalesce(org_kind, 'customer') <> 'reseller_operating'
  ) then
    raise exception 'ORGANIZATION_PRINCIPAL_BACKFILL_INCOMPLETE';
  end if;
end $$;

-- reseller_operating principals stay nullable until explicit designation after this migration.
-- Customer organizations require a principal.

create unique index if not exists organizations_principal_user_id_org_uidx
  on public.organizations (id, principal_user_id);

create or replace function public.enforce_organization_principal()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.principal_user_id is null then
    if coalesce(new.org_kind, 'customer') = 'reseller_operating' then
      return new;
    end if;
    raise exception 'ORGANIZATION_PRINCIPAL_REQUIRED';
  end if;

  if not exists (
    select 1
    from public.organization_memberships membership
    where membership.organization_id = new.id
      and membership.user_id = new.principal_user_id
      and membership.role = 'operator'
      and membership.status = 'active'
  ) then
    raise exception 'ORGANIZATION_PRINCIPAL_MEMBERSHIP_INVALID';
  end if;

  return new;
end;
$$;

drop trigger if exists organizations_principal_integrity on public.organizations;
create constraint trigger organizations_principal_integrity
  after insert or update of principal_user_id, org_kind on public.organizations
  deferrable initially deferred
  for each row
  execute function public.enforce_organization_principal();

create or replace function public.protect_organization_principal_membership()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  old_principal_id text;
  new_principal_id text;
begin
  if tg_op = 'DELETE' or (tg_op = 'UPDATE' and new.organization_id is distinct from old.organization_id) then
    select organization.principal_user_id
      into old_principal_id
    from public.organizations organization
    where organization.id = old.organization_id;

    if old_principal_id is not null and old.user_id = old_principal_id then
      raise exception 'ORGANIZATION_PRINCIPAL_PROTECTED';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  select organization.principal_user_id
    into new_principal_id
  from public.organizations organization
  where organization.id = new.organization_id;

  if new_principal_id is not null
     and old.user_id = new_principal_id
     and (new.status <> 'active' or new.role <> 'operator' or new.user_id <> old.user_id) then
    raise exception 'ORGANIZATION_PRINCIPAL_PROTECTED';
  end if;

  return new;
end;
$$;

drop trigger if exists organization_memberships_principal_protect on public.organization_memberships;
create trigger organization_memberships_principal_protect
  before update or delete on public.organization_memberships
  for each row
  execute function public.protect_organization_principal_membership();

-- Keep RLS helper aligned with the unified operator role.
create or replace function public.user_org_ids()
returns setof text as $$
  select membership.organization_id
  from public.organization_memberships membership
  join public.organizations organization
    on organization.id = membership.organization_id
  where membership.user_id = auth.uid()::text
    and membership.status = 'active'
    and membership.role = 'operator'
    and organization.status = 'active'
$$ language sql stable security definer set search_path = public;
