-- PREPARED — do not apply without Marc approval.
-- Phase 3 / NHO-30: invoice line items + ledger charge link on invoices.
-- Idempotent where practical. Does not post ledger rows or backfill line items.

-- ---------------------------------------------------------------------------
-- invoices: optional link to the ledger charge event that issued the receivable
-- ---------------------------------------------------------------------------
alter table public.invoices
  add column if not exists ledger_charge_event_id bigint
    references public.finance_ledger_entries(ledger_event_id) on delete restrict,
  add column if not exists legacy_charge_linked boolean not null default false;

create index if not exists idx_invoices_ledger_charge_event_id
  on public.invoices(ledger_charge_event_id)
  where ledger_charge_event_id is not null;

create index if not exists idx_invoices_org_legacy_charge_linked
  on public.invoices(organization_id, legacy_charge_linked)
  where legacy_charge_linked = true;

-- Org consistency: ledger charge event (when set) must belong to the invoice org.
create or replace function public.validate_invoice_ledger_charge_org()
returns trigger
language plpgsql
set search_path = public
as $function$
begin
  if new.ledger_charge_event_id is null then
    return new;
  end if;

  if not exists (
    select 1
    from public.finance_ledger_entries fle
    where fle.ledger_event_id = new.ledger_charge_event_id
      and fle.organization_id = new.organization_id
  ) then
    raise exception 'invoices.ledger_charge_event_id must reference a finance_ledger_entries row in the same organization';
  end if;

  return new;
end;
$function$;

drop trigger if exists trg_validate_invoice_ledger_charge_org on public.invoices;
create trigger trg_validate_invoice_ledger_charge_org
before insert or update of ledger_charge_event_id, organization_id on public.invoices
for each row execute function public.validate_invoice_ledger_charge_org();

-- ---------------------------------------------------------------------------
-- invoice_line_items: schedule-derived lines for issued invoices
-- ---------------------------------------------------------------------------
create table if not exists public.invoice_line_items (
  id text primary key,
  organization_id text not null references public.organizations(id) on delete cascade,
  invoice_id text not null references public.invoices(id) on delete cascade,
  line_type text not null
    check (line_type in (
      'rent',
      'prorated_rent',
      'fee',
      'penalty',
      'damage',
      'cleaning',
      'deposit',
      'other'
    )),
  description text not null,
  amount numeric(12,2) not null check (amount >= 0),
  currency_code text not null,
  source_lease_charge_template_id text
    references public.lease_charge_templates(id) on delete set null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_invoice_line_items_org_invoice
  on public.invoice_line_items(organization_id, invoice_id, sort_order, id);

create index if not exists idx_invoice_line_items_invoice_id
  on public.invoice_line_items(invoice_id);

create index if not exists idx_invoice_line_items_source_template
  on public.invoice_line_items(source_lease_charge_template_id)
  where source_lease_charge_template_id is not null;

-- Org consistency with parent invoice (and optional charge template).
create or replace function public.validate_invoice_line_item_org()
returns trigger
language plpgsql
set search_path = public
as $function$
begin
  if not exists (
    select 1
    from public.invoices i
    where i.id = new.invoice_id
      and i.organization_id = new.organization_id
  ) then
    raise exception 'invoice_line_items.organization_id must match parent invoices.organization_id';
  end if;

  if new.source_lease_charge_template_id is not null
     and not exists (
       select 1
       from public.lease_charge_templates lct
       where lct.id = new.source_lease_charge_template_id
         and lct.organization_id = new.organization_id
     ) then
    raise exception 'invoice_line_items.source_lease_charge_template_id must belong to the same organization';
  end if;

  return new;
end;
$function$;

drop trigger if exists trg_validate_invoice_line_item_org on public.invoice_line_items;
create trigger trg_validate_invoice_line_item_org
before insert or update on public.invoice_line_items
for each row execute function public.validate_invoice_line_item_org();

-- RLS baseline (service-role writes; member org-scoped read) — matches 0042 pattern.
alter table if exists public.invoice_line_items enable row level security;

drop policy if exists "members_read_own_org_invoice_line_items" on public.invoice_line_items;
create policy "members_read_own_org_invoice_line_items" on public.invoice_line_items
  as permissive for select to authenticated
  using (organization_id in (select public.user_org_ids()));

drop policy if exists "deny_invoice_line_items_write" on public.invoice_line_items;
create policy "deny_invoice_line_items_write" on public.invoice_line_items
  as restrictive for all to public
  using (false)
  with check (false);

comment on table public.invoice_line_items is
  'Phase 3 NHO-30: line items for issued invoices. Totals come from schedule/templates, not from later payments.';

comment on column public.invoices.ledger_charge_event_id is
  'Optional finance_ledger_entries.ledger_event_id for the charge posted when the invoice was issued.';

comment on column public.invoices.legacy_charge_linked is
  'True when this invoice was linked/backfilled from a pre-issue legacy payment/charge rather than issued first.';
