-- PREPARED — do not apply without Marc approval.
-- Phase 3 / NHO-33: organization reporting currency for mixed-currency presentation.

alter table public.organizations
  add column if not exists reporting_currency text not null default 'USD';

alter table public.organizations
  drop constraint if exists organizations_reporting_currency_len_check;
alter table public.organizations
  add constraint organizations_reporting_currency_len_check
  check (char_length(reporting_currency) between 3 and 8);

comment on column public.organizations.reporting_currency is
  'Phase 3 NHO-33: default currency for owner/manager reporting presentation. Operational invoice/payment currencies remain on their own rows.';
