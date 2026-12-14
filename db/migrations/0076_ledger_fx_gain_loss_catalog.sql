-- PREPARED — do not apply without Marc approval.
-- Phase 3 / NHO-33: FX gain/loss ledger categories as adjustments on
-- tenant_receivable (prefer Phase 2 pattern; no separate fx_clearing account).

-- Ensure receivable account exists (idempotent; already seeded by 0035/0072).
insert into public.finance_ledger_accounts (code, display_name, description, normal_balance)
values (
  'tenant_receivable',
  'Tenant receivable',
  'Operational receivables owed by a tenant to the lease ledger.',
  'debit'
)
on conflict (code) do nothing;

-- FX gain: settlement converts to more invoice-currency value than applied —
-- credit adjustment reducing tenant receivable (exchange gain clearing).
-- FX loss: settlement converts to less — debit adjustment increasing receivable.
insert into public.finance_ledger_categories (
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
values
  (
    'fx_gain',
    'FX gain',
    'Exchange gain on cross-currency payment application; credit adjustment on tenant_receivable.',
    array['adjustment'],
    array['tenant_receivable'],
    'credit',
    false,
    false,
    false
  ),
  (
    'fx_loss',
    'FX loss',
    'Exchange loss on cross-currency payment application; debit adjustment on tenant_receivable.',
    array['adjustment'],
    array['tenant_receivable'],
    'debit',
    false,
    false,
    false
  )
on conflict (category_code) do nothing;
