-- Applied 2026-12-14 to project limhbsmlftgiaqxpoxkf under Marc approval.
--
-- NHO-20 finance posting guards:
-- 1) Unique idempotency key for posted entries keyed by source + entry shape
-- 2) Minimal operating_expense account/category for NHO-21 expense posting

-- Idempotency: one posted entry per (org, source, entry_type, category).
-- Partial unique index excludes voided rows and rows without a source key.
create unique index if not exists uq_finance_ledger_entries_posted_source_idempotency
  on finance_ledger_entries (
    organization_id,
    source_type,
    source_id,
    entry_type,
    category_code
  )
  where status = 'posted'
    and source_type is not null
    and source_id is not null;

insert into finance_ledger_accounts (code, display_name, description, normal_balance)
values (
  'operating_expense',
  'Operating expense',
  'Organization operating expenses posted from the expenses module.',
  'debit'
)
on conflict (code) do nothing;

insert into finance_ledger_categories (
  category_code,
  display_name,
  description,
  allowed_entry_types,
  allowed_account_codes,
  direction_policy,
  allow_manual_direction,
  requires_approval,
  is_deposit_category
)
values (
  'operating_expense_charge',
  'Operating expense charge',
  'Expense create posts a charge against the operating_expense account.',
  array['charge'],
  array['operating_expense'],
  'debit',
  false,
  false,
  false
)
on conflict (category_code) do nothing;
