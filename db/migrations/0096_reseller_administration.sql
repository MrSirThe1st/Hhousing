-- Reseller commercial administration console.
-- DO NOT APPLY without explicit approval.
-- Compatible with existing reseller_admins, packages, brands and resellers.
-- Does not collect payments, write ledger rows, or change Haraka wholesale billing.

-- ---------------------------------------------------------------------------
-- Reseller organization identity, branding overrides and support contact.
-- Branding is stored on the reseller so multiple resellers can share a brand
-- without changing another reseller's presentation. Hosts, email delivery
-- credentials, Tawk IDs, maintenance and infrastructure stay on brands.
-- ---------------------------------------------------------------------------
alter table public.resellers
  add column if not exists legal_name text,
  add column if not exists contact_email text,
  add column if not exists contact_phone text,
  add column if not exists contact_whatsapp text,
  add column if not exists website_url text,
  add column if not exists address text,
  add column if not exists city text,
  add column if not exists country text,
  add column if not exists primary_color text,
  add column if not exists logo_url text,
  add column if not exists logo_dark_url text,
  add column if not exists favicon_url text,
  add column if not exists support_email text,
  add column if not exists support_phone text,
  add column if not exists support_hours text;

-- ---------------------------------------------------------------------------
-- Reseller-admin commercial permissions. Distinct from organization team
-- functions. Principal always has the full set at runtime.
-- Existing non-principal administrators receive the default commercial grant:
-- commercial, customers, packages and reports. Settings and administrator
-- management stay reserved for the principal or an explicit later grant.
-- ---------------------------------------------------------------------------
alter table public.reseller_admins
  add column if not exists permissions jsonb not null default '{
    "commercial": true,
    "customers": true,
    "packages": true,
    "reports": true,
    "settings": false,
    "admins": false
  }'::jsonb;

update public.reseller_admins
set permissions = '{
  "commercial": true,
  "customers": true,
  "packages": true,
  "reports": true,
  "settings": true,
  "admins": true
}'::jsonb
where is_principal = true;

update public.reseller_admins
set permissions = '{
  "commercial": true,
  "customers": true,
  "packages": true,
  "reports": true,
  "settings": false,
  "admins": false
}'::jsonb
where is_principal = false
  and (permissions is null or permissions = '{}'::jsonb);

-- ---------------------------------------------------------------------------
-- Commercial list pricing. Display only; does not create invoices or imply
-- that a payment was collected.
-- ---------------------------------------------------------------------------
alter table public.commercial_packages
  add column if not exists list_price_amount numeric(12, 2),
  add column if not exists list_price_currency text not null default 'USD',
  add column if not exists billing_period text not null default 'monthly';

alter table public.commercial_packages
  drop constraint if exists commercial_packages_billing_period_check;

alter table public.commercial_packages
  add constraint commercial_packages_billing_period_check
  check (billing_period in ('monthly', 'yearly'));

alter table public.commercial_packages
  drop constraint if exists commercial_packages_list_price_currency_check;

alter table public.commercial_packages
  add constraint commercial_packages_list_price_currency_check
  check (list_price_currency in ('USD', 'CDF'));

alter table public.commercial_packages
  drop constraint if exists commercial_packages_list_price_amount_check;

alter table public.commercial_packages
  add constraint commercial_packages_list_price_amount_check
  check (list_price_amount is null or list_price_amount >= 0);

-- ---------------------------------------------------------------------------
-- Reseller administrator invitations (staff access, not customer onboarding).
-- ---------------------------------------------------------------------------
create table if not exists public.reseller_admin_invitations (
  id text primary key,
  reseller_id text not null references public.resellers(id) on delete cascade,
  brand_id text not null references public.brands(id) on delete cascade,
  contact_email text not null,
  permissions jsonb not null default '{
    "commercial": true,
    "customers": true,
    "packages": true,
    "reports": true,
    "settings": false,
    "admins": false
  }'::jsonb,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  revoked_at timestamptz,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'expired', 'revoked')),
  created_by_user_id uuid references auth.users(id) on delete set null,
  accepted_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists reseller_admin_invitations_reseller_status_idx
  on public.reseller_admin_invitations (reseller_id, status, created_at desc);

create unique index if not exists reseller_admin_invitations_pending_email_uidx
  on public.reseller_admin_invitations (reseller_id, lower(contact_email))
  where status = 'pending';

alter table public.reseller_admin_invitations enable row level security;

-- No authenticated write/read policies: server pg bypasses RLS.

-- Reseller-scoped audit lookup on existing platform_audit_logs metadata.
create index if not exists platform_audit_logs_reseller_id_idx
  on public.platform_audit_logs ((metadata ->> 'resellerId'), created_at desc);
