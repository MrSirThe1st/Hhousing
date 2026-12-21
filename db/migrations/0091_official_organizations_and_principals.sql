-- Official operating organizations and explicit principal designation.
-- DO NOT APPLY without explicit approval.
-- Does not hardcode principal email addresses. Designation is an explicit flag.

alter table public.platform_admins
  add column if not exists is_principal boolean not null default false;

create unique index if not exists platform_admins_one_principal_uidx
  on public.platform_admins ((is_principal))
  where is_principal = true;

alter table public.reseller_admins
  add column if not exists is_principal boolean not null default false;

create unique index if not exists reseller_admins_one_principal_per_reseller_uidx
  on public.reseller_admins (reseller_id)
  where is_principal = true;

alter table public.organizations
  drop constraint if exists organizations_org_kind_check;

alter table public.organizations
  add constraint organizations_org_kind_check
  check (org_kind in ('customer', 'platform_operating', 'reseller_operating'));

do $$
begin
  if exists (
    select 1
    from public.organizations
    where org_kind = 'platform_operating'
    group by org_kind
    having count(*) > 1
  ) then
    raise exception 'MULTIPLE_PLATFORM_OPERATING_ORGS';
  end if;

  if exists (
    select reseller_id
    from public.organizations
    where org_kind = 'reseller_operating'
    group by reseller_id
    having count(*) > 1
  ) then
    raise exception 'MULTIPLE_RESELLER_OPERATING_ORGS';
  end if;

  if exists (
    select 1
    from public.organizations
    where org_kind = 'reseller_operating'
      and reseller_id is null
  ) then
    raise exception 'RESELLER_OPERATING_ORG_REQUIRES_RESELLER';
  end if;
end $$;

alter table public.organizations
  drop constraint if exists organizations_reseller_operating_reseller_required;

alter table public.organizations
  add constraint organizations_reseller_operating_reseller_required
  check (org_kind <> 'reseller_operating' or reseller_id is not null);

create unique index if not exists organizations_one_platform_operating_uidx
  on public.organizations ((org_kind))
  where org_kind = 'platform_operating';

create unique index if not exists organizations_one_reseller_operating_uidx
  on public.organizations (reseller_id)
  where org_kind = 'reseller_operating';

-- Reuse the existing Nhood operating organization. Do not insert a duplicate.
update public.organizations
set org_kind = 'reseller_operating'
where id = 'org_nhood_operating_synthetic'
  and org_kind is distinct from 'reseller_operating';

create or replace function public.protect_last_platform_admin()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE'
     and old.status = 'active'
     and (new.status <> 'active' or (old.is_principal = true and new.is_principal = false)) then
    if old.is_principal = true and new.is_principal = false and new.status = 'active' then
      -- Transfer clears the current principal first, then designates the successor
      -- in the same transaction. A deferred constraint trigger requires one principal at commit.
      return new;
    end if;

    if new.status <> 'active' then
      if old.is_principal = true then
        raise exception 'PLATFORM_PRINCIPAL_PROTECTED';
      end if;
      if (
        select count(*) from public.platform_admins where status = 'active'
      ) <= 1 then
        raise exception 'LAST_PLATFORM_ADMIN_PROTECTED';
      end if;
    end if;
  end if;

  if tg_op = 'DELETE' then
    if old.is_principal = true then
      raise exception 'PLATFORM_PRINCIPAL_PROTECTED';
    end if;
    if old.status = 'active' and (
      select count(*) from public.platform_admins where status = 'active'
    ) <= 1 then
      raise exception 'LAST_PLATFORM_ADMIN_PROTECTED';
    end if;
    return old;
  end if;

  return new;
end;
$$;

drop trigger if exists platform_admins_last_admin_protect on public.platform_admins;
create trigger platform_admins_last_admin_protect
  before update or delete on public.platform_admins
  for each row
  execute function public.protect_last_platform_admin();

create or replace function public.protect_last_reseller_admin()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE'
     and old.is_principal = true
     and new.is_principal = false
     and new.status = 'active' then
    -- Transfer clears the current principal first, then designates the successor
    -- in the same transaction. A deferred constraint trigger requires one principal at commit.
    return new;
  end if;

  if tg_op = 'UPDATE'
     and old.status = 'active'
     and new.status <> 'active' then
    if old.is_principal = true then
      raise exception 'RESELLER_PRINCIPAL_PROTECTED';
    end if;
    if (
      select count(*)
      from public.reseller_admins
      where reseller_id = old.reseller_id
        and status = 'active'
    ) <= 1 then
      raise exception 'LAST_RESELLER_ADMIN_PROTECTED';
    end if;
  end if;

  if tg_op = 'DELETE' then
    if old.is_principal = true then
      raise exception 'RESELLER_PRINCIPAL_PROTECTED';
    end if;
    if old.status = 'active' and (
      select count(*)
      from public.reseller_admins
      where reseller_id = old.reseller_id
        and status = 'active'
    ) <= 1 then
      raise exception 'LAST_RESELLER_ADMIN_PROTECTED';
    end if;
    return old;
  end if;

  return new;
end;
$$;

drop trigger if exists reseller_admins_last_admin_protect on public.reseller_admins;
create trigger reseller_admins_last_admin_protect
  before update or delete on public.reseller_admins
  for each row
  execute function public.protect_last_reseller_admin();

create or replace function public.enforce_platform_principal_present()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Enforce only after a principal has been designated at least once.
  if exists (select 1 from public.platform_admins where is_principal = true)
     and not exists (
       select 1 from public.platform_admins
       where status = 'active' and is_principal = true
     ) then
    raise exception 'PLATFORM_PRINCIPAL_REQUIRED';
  end if;
  return null;
end;
$$;

drop trigger if exists platform_admins_principal_present on public.platform_admins;
create constraint trigger platform_admins_principal_present
  after insert or update or delete on public.platform_admins
  deferrable initially deferred
  for each row
  execute function public.enforce_platform_principal_present();

create or replace function public.enforce_reseller_principal_present()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  target_reseller_id text;
begin
  target_reseller_id := coalesce(new.reseller_id, old.reseller_id);
  if exists (
       select 1 from public.reseller_admins
       where reseller_id = target_reseller_id and is_principal = true
     )
     and not exists (
       select 1 from public.reseller_admins
       where reseller_id = target_reseller_id
         and status = 'active'
         and is_principal = true
     ) then
    raise exception 'RESELLER_PRINCIPAL_REQUIRED';
  end if;
  return null;
end;
$$;

drop trigger if exists reseller_admins_principal_present on public.reseller_admins;
create constraint trigger reseller_admins_principal_present
  after insert or update or delete on public.reseller_admins
  deferrable initially deferred
  for each row
  execute function public.enforce_reseller_principal_present();
