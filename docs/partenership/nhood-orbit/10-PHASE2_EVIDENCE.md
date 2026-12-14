# Phase 2 — Financial ledger foundation evidence

**Implemented:** 2026-12-14 (Africa/Lubumbashi)  
**Workspace:** `/Users/marcim/Hhousing`  
**Scope:** NHO-20 → NHO-24 + ledger-primary cutover (+ NHO-32 void/reverse slice)  
**Architecture:** **Ledger-primary** (no prolonged dual-run; no silent ops money SoT)  

NHO-2 remains **Partial**. WhatsApp App Secret remains **deferred**. Phase 3 app/migration-prep: see `11-PHASE3_EVIDENCE.md` (migrations `0073`–`0079` not applied).

---

## Status summary

| ID | Status | Notes |
|---|---|---|
| NHO-20 | **Done (prod catalog + code)** | Posting service; `0071` + `0072` catalog live; idempotency index live |
| NHO-21 | **Done** | Transactional dual-write on Core money paths; void/adjust via NHO-32 slice |
| NHO-22 | **Done** | Deposits = liability only; backfilled `deposit_received`; reports exclude deposits from revenue |
| NHO-23 | **Done (code)** | Shared proration; V1 completion snapshot+hash+boundary |
| NHO-24 | **Done (ledger-primary)** | Manager/owner collected income + expenses + deposit liability from ledger |
| NHO-32 (slice) | **Done (partial forward)** | Expense update/delete void/repost; payment cancel+void helper; full invoice/FX still Phase 3 |

---

## Migration safety

| Check | Result |
|---|---|
| WAL | `wal_level=logical`, `archive_mode=on`, `max_wal_senders=5` |
| `0071` | Applied earlier — idempotency index + expense catalog |
| Catalog gap | **STOP discovered:** live DB had only `operating_expense*` (0035 seed missing) |
| `0072` | **Applied** — restored full `0035` accounts/categories (+ expense) idempotently |
| Ledger before backfill | `0` rows |

---

## Historical backfill

| Step | Result |
|---|---|
| Dry-run | **PASS** — planHash `65b35c7e…`; 1154 planned posts; cancelled 5 skipped; pending deposits 4 skipped |
| Validation | tenant_payment / deposit_received / operating_expense / charge counts **matched ops** |
| Apply | **PASS** — inserted **1154**; `skippedExisting=0`; final `ledger_rows=1154` |
| Post-backfill reconcile | Org category totals **diff 0.00**; lease AR/deposit **0 mismatches / 104 compared** |

### Mapping used (no invented amounts)

| Ops | Ledger |
|---|---|
| Non-cancelled non-deposit payment | `*:charge` receivable debit |
| Paid non-deposit | + `*:payment` `tenant_payment` credit |
| Paid deposit | `*:deposit_received` liability credit only |
| Expense | `operating_expense_charge` |
| Cancelled / pending deposit | skipped |

Script: `apps/web-manager/scripts/finance-ledger-backfill.mjs` (`--dry-run` / `--apply`).

---

## Ledger-primary read cutover

| Surface | Source after cutover |
|---|---|
| Revenus / reports / finance CSV-PDF | Ledger `tenant_payment` + deposit activity + operating expenses |
| Dashboard paid MTD / collected trend | Ledger collected |
| Owner paid income / monthly income | Ledger collected |
| Deposit liability KPIs | Ledger |
| Overdue/pending lists, badges, mobile totalDue, mark-paid UX | **Ops `payments`** (workflow only) |

**Forbidden:** silent fallback from ledger KPIs to payments/expenses money sums.

---

## Write-path consistency

- Payment create / mark-paid / expense create / recurring / move-out refund: post via finance helpers; transactional wrapper when `transactional: true`.
- Expense update/delete: void (+repost on update).
- Payment cancel helper voids related ledger posts (service-level; product cancel UI may still be absent).
- Duplicate posts prevented by app idempotency + `uq_finance_ledger_entries_posted_source_idempotency`.

---

## Tests (actual)

| Suite | Result |
|---|---|
| `pnpm -C packages/domain test` | **16 passed** |
| `pnpm -C packages/data-access test` | **24 passed** |
| Focused web-manager finance vitest | **31 passed** |
| `pnpm -C apps/web-manager typecheck` | **passed** |
| Live post-backfill SQL reconcile | **OK** |

---

## Production smoke

**App deploy commit:** `d5c6aaa` on `main` (Vercel production).

**Live DB smoke (post-backfill):** `posted=1154`, `accounts=3`, `active categories=14`, `orgs_with_ledger=12`. Category totals matched ops (diff 0). Lease AR/deposit mismatches: 0/104.

Operator UI smoke after deploy (authenticated):

1. Manager Revenus / Dépenses / Rapports show non-zero multi-currency totals from ledger (not empty).
2. Owner portal paid income aligns with ledger collected for scoped leases.
3. Create payment → mark paid → ledger gains charge + tenant_payment.
4. Create expense → ledger `operating_expense_charge`.
5. Deposit paid → `deposit_received` only (not revenue).
6. Overdue badges / payment lists still work from ops tables.

---

## Outstanding (do not block Phase 2 ledger-primary claim)

1. NHO-2 Partial (PITR dashboard drill).
2. WhatsApp App Secret deferred.
3. Phase 3 code complete — production apply of `0073`–`0079` + deploy still needs Marc (`11-PHASE3_EVIDENCE.md`).
4. Retention-as-revenue settlement still deferred.
5. Invoice / `lease_credit_balances` remain non-SoT for Core financial reports until issue path is live in prod.

**Do not begin Phase 4 without Marc approval.**
