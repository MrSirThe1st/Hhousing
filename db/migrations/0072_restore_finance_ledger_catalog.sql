-- Applied under Phase 2 ledger-primary cutover after discovering live catalog
-- only contained 0071 operating_expense rows (0035 seed missing).
-- Idempotent restore of canonical accounts/categories from 0035 + keep 0071 expense.

insert into finance_ledger_accounts (code, display_name, description, normal_balance)
values
  ('tenant_receivable', 'Tenant receivable', 'Operational receivables owed by a tenant to the lease ledger.', 'debit'),
  ('deposit_liability', 'Deposit liability', 'Security deposits held on behalf of tenants and refundable after settlement.', 'credit'),
  ('operating_expense', 'Operating expense', 'Organization operating expenses posted from the expenses module.', 'debit')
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
values
  ('rent_charge', 'Rent charge', 'Standard rent receivable posted to tenant receivable.', array['charge'], array['tenant_receivable'], 'debit', false, false, false),
  ('prorated_rent_charge', 'Prorated rent charge', 'Partial rent charge generated from shared proration rules.', array['charge'], array['tenant_receivable'], 'debit', false, false, false),
  ('fee_charge', 'Fee charge', 'Lease fee or administrative fee charged to tenant.', array['charge'], array['tenant_receivable'], 'debit', false, false, false),
  ('penalty_charge', 'Penalty charge', 'Late or breach penalty charged to tenant.', array['charge'], array['tenant_receivable'], 'debit', false, false, false),
  ('damage_charge', 'Damage charge', 'Move-out or inspection damage charge billed to tenant.', array['charge'], array['tenant_receivable'], 'debit', false, false, false),
  ('cleaning_charge', 'Cleaning charge', 'Move-out cleaning charge billed to tenant.', array['charge'], array['tenant_receivable'], 'debit', false, false, false),
  ('tenant_payment', 'Tenant payment', 'Cash collection reducing tenant receivable.', array['payment'], array['tenant_receivable'], 'credit', false, false, false),
  ('deposit_received', 'Deposit received', 'Security deposit intake increasing liability.', array['liability_movement'], array['deposit_liability'], 'credit', false, false, true),
  ('deposit_refund', 'Deposit refund', 'Security deposit refund decreasing liability.', array['liability_movement'], array['deposit_liability'], 'debit', false, false, true),
  ('credit_adjustment', 'Credit adjustment', 'Receivable credit adjustment reducing tenant receivable.', array['adjustment'], array['tenant_receivable'], 'credit', false, false, false),
  ('writeoff_adjustment', 'Write-off adjustment', 'Approved write-off reducing tenant receivable.', array['adjustment'], array['tenant_receivable'], 'credit', false, true, false),
  ('other_adjustment', 'Other adjustment', 'Manually approved tenant receivable adjustment.', array['adjustment'], array['tenant_receivable'], 'caller_supplied', true, true, false),
  ('liability_correction', 'Liability correction', 'Manually approved deposit liability correction.', array['adjustment'], array['deposit_liability'], 'caller_supplied', true, true, false),
  ('operating_expense_charge', 'Operating expense charge', 'Expense create posts a charge against the operating_expense account.', array['charge'], array['operating_expense'], 'debit', false, false, false)
on conflict (category_code) do nothing;
