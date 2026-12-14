-- PREPARED — do not apply without Marc approval.
-- Phase 3 / NHO-31: payment allocation status for matched/unmatched receipts.
-- FX snapshot columns live in 0074; this migration hardens allocation visibility.
--
-- v1 constraint note: invoice_payment_applications already has
-- unique (organization_id, payment_id) — one payment may apply to at most one
-- invoice. Multi-invoice split allocation is out of scope for v1.

alter table public.payments
  add column if not exists allocation_status text;

-- Backfill from existing applications before enforcing NOT NULL / default.
-- fully_applied: has an application and applied_amount >= payment.amount
-- partially_applied: has an application and applied_amount < payment.amount
-- unapplied: no application row
update public.payments p
set allocation_status = case
  when exists (
    select 1
    from public.invoice_payment_applications ipa
    where ipa.payment_id = p.id
      and ipa.organization_id = p.organization_id
      and ipa.applied_amount >= p.amount
  ) then 'fully_applied'
  when exists (
    select 1
    from public.invoice_payment_applications ipa
    where ipa.payment_id = p.id
      and ipa.organization_id = p.organization_id
  ) then 'partially_applied'
  else 'unapplied'
end
where p.allocation_status is null;

alter table public.payments
  alter column allocation_status set default 'unapplied';

update public.payments
set allocation_status = 'unapplied'
where allocation_status is null;

alter table public.payments
  alter column allocation_status set not null;

alter table public.payments
  drop constraint if exists payments_allocation_status_check;
alter table public.payments
  add constraint payments_allocation_status_check
  check (allocation_status in ('unapplied', 'partially_applied', 'fully_applied'));

create index if not exists idx_payments_org_allocation_status
  on public.payments(organization_id, allocation_status);

comment on column public.payments.allocation_status is
  'Phase 3 NHO-31: unmatched (unapplied), partial, or fully applied to an issued invoice. App code must keep this in sync with invoice_payment_applications. v1 remains one-payment-one-invoice via unique (organization_id, payment_id) on applications.';
