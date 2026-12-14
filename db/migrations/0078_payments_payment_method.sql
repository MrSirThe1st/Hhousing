-- PREPARED — do not apply without Marc approval.
-- Phase 3 / NHO-36: payment method/channel for receipt evidence.

alter table public.payments
  add column if not exists payment_method text;

alter table public.payments
  drop constraint if exists payments_payment_method_check;
alter table public.payments
  add constraint payments_payment_method_check
  check (
    payment_method is null
    or payment_method in ('cash', 'bank_transfer', 'mobile_money', 'card', 'other')
  );

create index if not exists idx_payments_org_payment_method
  on public.payments(organization_id, payment_method)
  where payment_method is not null;

comment on column public.payments.payment_method is
  'Phase 3 NHO-36: optional collection channel for receipt evidence (cash, bank_transfer, mobile_money, card, other).';
