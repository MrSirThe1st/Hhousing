-- PREPARED — do not apply without Marc approval.
-- Phase 3 / NHO-34: effective-dated lease economic terms (rent amendments).
-- Charge-template start_date/end_date already support schedule amendments;
-- this table is the minimal rent-terms history without rewriting leases row history.

create table if not exists public.lease_economic_terms (
  id text primary key,
  organization_id text not null references public.organizations(id) on delete cascade,
  lease_id text not null references public.leases(id) on delete cascade,
  effective_date date not null,
  monthly_rent_amount numeric(12,2) not null check (monthly_rent_amount > 0),
  currency_code text not null,
  created_by_user_id text,
  created_at timestamptz not null default now(),
  note text,
  unique (lease_id, effective_date)
);

create index if not exists idx_lease_economic_terms_org_lease_effective
  on public.lease_economic_terms(organization_id, lease_id, effective_date desc);

create index if not exists idx_lease_economic_terms_lease_effective
  on public.lease_economic_terms(lease_id, effective_date desc);

create or replace function public.validate_lease_economic_terms_org()
returns trigger
language plpgsql
set search_path = public
as $function$
begin
  if not exists (
    select 1
    from public.leases l
    where l.id = new.lease_id
      and l.organization_id = new.organization_id
  ) then
    raise exception 'lease_economic_terms.organization_id must match parent leases.organization_id';
  end if;

  return new;
end;
$function$;

drop trigger if exists trg_validate_lease_economic_terms_org on public.lease_economic_terms;
create trigger trg_validate_lease_economic_terms_org
before insert or update on public.lease_economic_terms
for each row execute function public.validate_lease_economic_terms_org();

alter table if exists public.lease_economic_terms enable row level security;

drop policy if exists "members_read_own_org_lease_economic_terms" on public.lease_economic_terms;
create policy "members_read_own_org_lease_economic_terms" on public.lease_economic_terms
  as permissive for select to authenticated
  using (organization_id in (select public.user_org_ids()));

drop policy if exists "deny_lease_economic_terms_write" on public.lease_economic_terms;
create policy "deny_lease_economic_terms_write" on public.lease_economic_terms
  as restrictive for all to public
  using (false)
  with check (false);

comment on table public.lease_economic_terms is
  'Phase 3 NHO-34: effective-dated monthly rent terms. Past invoices/payments/ledger remain untouched; future issuance uses the latest effective terms.';
