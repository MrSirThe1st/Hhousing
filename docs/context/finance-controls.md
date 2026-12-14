# Finance Controls (Source-of-Truth Rules)

Status: canonical controls for move-in, move-out, reporting, and settlement.

**Architectural transition (2026-12-14):** Haraka is **ledger-primary**. Competing payments/expenses money totals for revenue, expenses, deposit liability, and collected balances are forbidden. `payments` and `expenses` remain **operational workflow** tables (status, due dates, mark-paid UX, mobile due, overdue badges) and must post to `finance_ledger_entries` transactionally. Do not silently fall back to ops aggregates for financial KPIs.

## Core Invariants

1. Ledger is the only financial source of truth.
2. Operational lease balances and financial account balances are separate views.
3. Snapshot outputs are immutable audit artifacts, never source data.
4. Deposit is liability movement only, never operational revenue.

## Ledger Semantics

- `entry_type` = accounting behavior (`charge`, `payment`, `liability_movement`, `adjustment`)
- `category` = business meaning (`rent`, `deposit`, `refund`, `damage`, `fee`, ...)

DB constraints must enforce allowed `entry_type`/`category` combinations.

## Deposit Rule (Hard)

- Deposit in: increase liability.
- Deposit out: decrease liability.
- Deposit cannot post as operational charge or revenue event.

## Shared Proration Rule

Proration logic is single-source shared service used by move-in and move-out.
No duplicate formulas in UI routes or feature-specific services.

## Closure Snapshot Rule

Snapshot generation boundary is deterministic:

- Generate snapshot from ledger rows up to `closure_ledger_event_id`.
- Do not use timestamp-only boundaries.
- Store snapshot + boundary id + hash.
- Snapshot is immutable after closure.

## Corrections and reversals

- Do not rewrite posted history in place for business corrections.
- Void (`status = voided`) and/or post reversing entries with new deterministic `source_id`s.
- Expense update/delete and payment cancel must keep ledger consistent (void/reverse).
- Backfill and posts are idempotent on `(organization_id, source_type, source_id, entry_type, category_code)` for posted rows.

## Reporting (ledger-primary)

| Concern | Source |
|---|---|
| Collected revenue / owner paid income | Posted `tenant_payment` (never deposits) |
| Deposit liability | `deposit_liability` account / `deposit_received` activity |
| Operating expenses | `operating_expense_charge` |
| Overdue / pending workflow lists | Operational `payments` (not money SoT) |

## Reconciliation

Required checks:

1. Lease operational balance projection matches ledger-derived lease balance.
2. Deposit liability projection matches ledger-derived liability totals.
3. Move-out snapshot totals match ledger totals at `closure_ledger_event_id`.
4. Closed move-out has complete settlement state.

## Severity Classes

1. Blocking: invariant violation, deposit misclassification, invalid closure, silent ops money fallback in Core reports.
2. Drift anomaly: recurrent epsilon mismatches, misuse spikes, adjustment churn.
3. Warning: cache staleness and non-critical metadata mismatch.

## Implementation Gate

Any new finance-related route must post via the finance posting service (same transaction as the ops write when practical) and must not bypass ledger writes. Manager/owner financial reports must read the ledger; empty ledger yields empty/zero financial totals — never a silent payments fallback.
