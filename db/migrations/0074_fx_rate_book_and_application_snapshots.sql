-- PREPARED — do not apply without Marc approval.
-- Phase 3 / NHO-33: append-only exchange rate book + FX snapshot columns on
-- invoice_payment_applications. All new application FX columns are nullable
-- so legacy same-currency rows remain valid without backfill.

-- ---------------------------------------------------------------------------
-- exchange_rates (append-only rate book)
-- Meaning: 1 unit of base_currency = rate units of quote_currency.
-- ---------------------------------------------------------------------------
create table if not exists public.exchange_rates (
  id text primary key,
  organization_id text not null references public.organizations(id) on delete cascade,
  base_currency text not null,
  quote_currency text not null,
  rate numeric(18,6) not null check (rate > 0),
  effective_date date not null,
  created_by_user_id text,
  created_at timestamptz not null default now(),
  constraint exchange_rates_currencies_distinct check (base_currency <> quote_currency),
  constraint exchange_rates_currency_code_len check (
    char_length(base_currency) between 3 and 8
    and char_length(quote_currency) between 3 and 8
  )
);

-- Append-only uniqueness: multiple rates on the same day are allowed as distinct
-- snapshots distinguished by created_at (do not update prior rows).
create unique index if not exists uq_exchange_rates_org_pair_effective_created
  on public.exchange_rates (
    organization_id,
    base_currency,
    quote_currency,
    effective_date,
    created_at
  );

-- Lookup: latest rate for org + pair as of an effective_date.
create index if not exists idx_exchange_rates_org_pair_effective_desc
  on public.exchange_rates (
    organization_id,
    base_currency,
    quote_currency,
    effective_date desc,
    created_at desc
  );

alter table if exists public.exchange_rates enable row level security;

drop policy if exists "members_read_own_org_exchange_rates" on public.exchange_rates;
create policy "members_read_own_org_exchange_rates" on public.exchange_rates
  as permissive for select to authenticated
  using (organization_id in (select public.user_org_ids()));

drop policy if exists "deny_exchange_rates_write" on public.exchange_rates;
create policy "deny_exchange_rates_write" on public.exchange_rates
  as restrictive for all to public
  using (false)
  with check (false);

comment on table public.exchange_rates is
  'Phase 3 NHO-33: append-only manual FX rate book. 1 base_currency = rate quote_currency.';

-- ---------------------------------------------------------------------------
-- invoice_payment_applications: FX settlement snapshots (nullable for legacy)
-- ---------------------------------------------------------------------------
alter table public.invoice_payment_applications
  add column if not exists original_amount numeric(12,2),
  add column if not exists original_currency_code text,
  add column if not exists applied_rate numeric(18,6),
  add column if not exists exchange_rate_id text
    references public.exchange_rates(id) on delete restrict,
  add column if not exists converted_amount numeric(12,2),
  add column if not exists rate_selected_by_user_id text,
  add column if not exists rate_selected_at timestamptz;

-- Soft checks (null-safe) for backfill-safe FX snapshots.
alter table public.invoice_payment_applications
  drop constraint if exists invoice_payment_applications_original_amount_check;
alter table public.invoice_payment_applications
  add constraint invoice_payment_applications_original_amount_check
  check (original_amount is null or original_amount > 0);

alter table public.invoice_payment_applications
  drop constraint if exists invoice_payment_applications_applied_rate_check;
alter table public.invoice_payment_applications
  add constraint invoice_payment_applications_applied_rate_check
  check (applied_rate is null or applied_rate > 0);

alter table public.invoice_payment_applications
  drop constraint if exists invoice_payment_applications_converted_amount_check;
alter table public.invoice_payment_applications
  add constraint invoice_payment_applications_converted_amount_check
  check (converted_amount is null or converted_amount > 0);

create index if not exists idx_invoice_payment_applications_exchange_rate_id
  on public.invoice_payment_applications(exchange_rate_id)
  where exchange_rate_id is not null;

-- When an exchange_rate_id is set, it must belong to the same organization.
create or replace function public.validate_invoice_payment_application_fx_org()
returns trigger
language plpgsql
set search_path = public
as $function$
begin
  if new.exchange_rate_id is null then
    return new;
  end if;

  if not exists (
    select 1
    from public.exchange_rates er
    where er.id = new.exchange_rate_id
      and er.organization_id = new.organization_id
  ) then
    raise exception 'invoice_payment_applications.exchange_rate_id must belong to the same organization';
  end if;

  return new;
end;
$function$;

drop trigger if exists trg_validate_invoice_payment_application_fx_org
  on public.invoice_payment_applications;
create trigger trg_validate_invoice_payment_application_fx_org
before insert or update of exchange_rate_id, organization_id
on public.invoice_payment_applications
for each row execute function public.validate_invoice_payment_application_fx_org();

comment on column public.invoice_payment_applications.original_amount is
  'Payment amount in original_currency_code at apply time (nullable for legacy same-currency rows).';
comment on column public.invoice_payment_applications.applied_rate is
  'Rate used: 1 original_currency unit in invoice currency terms (or per rate book convention).';
comment on column public.invoice_payment_applications.converted_amount is
  'Amount applied in the invoice currency after conversion/rounding.';
