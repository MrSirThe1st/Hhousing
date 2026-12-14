# Phase 3 — Leases, invoices and FX evidence

**Implemented:** 2026-12-14 (Africa/Lubumbashi)  
**Workspace:** `/Users/marcim/Hhousing`  
**Scope:** NHO-30 → NHO-36  
**Architecture:** Ledger-primary preserved; **invoice issue** posts period AR; mark-paid = settlement only  

NHO-2 remains **Partial**. WhatsApp App Secret remains **deferred**. **Phase 4 not started.**

---

## Status summary

| ID | Status | Notes |
|---|---|---|
| NHO-30 | **Done (prod schema + code)** | Issue-before-collect; per-line charge categories; legacy link; create/recurring skip-charge + lease+period advisory lock |
| NHO-31 | **Done (prod schema + code)** | Allocate to issued invoices; unmatched receipts; `allocation_status` live |
| NHO-32 | **Done (invoice path)** | Void retains applications (FX snapshots); reverse uses converted_amount; Phase 2 expense/cancel helpers reused |
| NHO-33 | **Done (prod schema + code)** | Rate book + FX snapshots; ordinary convert ≠ auto G/L |
| NHO-34 | **Done (prod schema + code)** | `lease_economic_terms` live |
| NHO-35 | **Done (code)** | Cron `update-overdue` + arrears aging API |
| NHO-36 | **Done (prod schema + code)** | `payment_method` live |

---

## Operational readiness (pre-apply)

| Check | Result |
|---|---|
| WAL / archive | `wal_level=logical`, `archive_mode=on`, `max_wal_senders=5` |
| Rollback | Vendor PITR/daily backup (NHO-2 Partial — dashboard retention unverified); schema additive/idempotent; app rollback = prior Vercel deployment |
| Compat | Additive columns/tables; nullable FX snapshots; 0079 metadata backfill only |
| Legacy invoice↔charge | **1** non-void period invoice; **exact match** (delta 0); **0** amount/ccy mismatches |
| No-period invoices | 7 paid (legacy payment-sync); not issue-path; no money rewrite |
| Concurrent double AR | Unique `(org,lease,period)` non-void invoices; `skipChargeBecauseIssuedInvoice`; shared `pg_advisory_xact_lock(invchg:org:lease:period)` on issue + payment create/recurring |
| FX reverse | Void **retains** applications; reverse prefers `converted_amount` (invoice currency) |
| Charge categories | Per-line posts: rent/fee/penalty/damage/cleaning/prorated; **deposit lines skip** receivable |
| Money backfill dry-run | **PASS** — `plannedLedgerRewrites=0`; 0079 preview fully_applied=8 / unapplied=889; no separate money backfill required |

Script: `apps/web-manager/scripts/phase3-backfill-dry-run.mjs`

---

## Migrations applied (production)

| Migration | Result |
|---|---|
| `0073_invoice_issue_foundation.sql` | Applied |
| `0074_fx_rate_book_and_application_snapshots.sql` | Applied |
| `0075_org_reporting_currency.sql` | Applied |
| `0076_ledger_fx_gain_loss_catalog.sql` | Applied (`fx_gain`/`fx_loss`) |
| `0077_lease_economic_amendments.sql` | Applied |
| `0078_payments_payment_method.sql` | Applied |
| `0079_invoice_application_fx_hardening.sql` | Applied — `UPDATE 897` allocation_status |

**Metadata-only post-migrate:** linked exact-match period invoice `inv_7409367c3ed54d50b1363dd082c1d6df` → `ledger_charge_event_id=435`, `legacy_charge_linked=true` (no ledger amount change).

---

## Locked policies (live)

### Charge SoT
- `issueInvoice` posts per-line receivable charges (`source_type=invoice`, `source_id={invoiceId}:charge:{lineType}:{sort}`) **or** links Phase 2 payment charge for lease+period.
- Mark-paid / allocate = settlement only.
- Payment create + generate-recurring: advisory lock + `hasIssuedInvoiceForPeriodOnClient` → skip charge.

### FX settlement
- Append-only rate book; `1 base = rate quote`; decimal helpers; application snapshots immutable.
- v1: ordinary conversion does not post `fx_gain`/`fx_loss`.

---

## Tests (actual)

| Suite | Result |
|---|---|
| `pnpm -C packages/domain test` | **49 passed** |
| `pnpm -C packages/data-access test` | **40 passed** |
| Focused web-manager finance vitest | **18 passed** |
| `pnpm -C apps/web-manager typecheck` | **passed** |
| Backfill dry-run | **PASS** |

### Finance-auditor (pre-deploy)

Overall **PASS WITH NOTES** (then follow-ups applied): unmatched credit clawback gated; void retains FX apps; per-line categories; concurrent advisory locks.

---

## Post-deploy verification checklist

Operator / SQL smoke after app deploy:

1. Issue USD period invoice (no payment) → ledger charge(s) by category; `amount_paid=0`.
2. Create payment / recurring for same period → **no** second receivable charge.
3. Partial then full allocate → invoice `partial`→`paid`; unique application.
4. Pay with no issued invoice → `allocation_status=unapplied`.
5. Overpay → lease credit; later allocate consumes credit.
6. USD invoice + CDF receipt at rate book → snapshot originals/rate/converted; remainder USD.
7. Void invoice / cancel payment → balances + ledger consistent; FX reverse uses converted amount.
8. Amend rent effective date → past invoices unchanged; next issue uses new rent.
9. Cron/internal `update-overdue` + arrears aging buckets without opening payments page.
10. Ledger posted count / org coverage stable vs pre-deploy (1154+); Haraka lists/dashboard still load.

---

## Explicit non-actions

1. No money-modifying historical ledger rewrite (none required).
2. **No Phase 4** without Marc approval.
3. NHO-2 remains Partial; WhatsApp deferred.
4. Live FX feeds not in scope.

---

## Deploy

**App deploy:** push Phase 3 commit to `main` (Vercel production). Record commit SHA below after push.

| Field | Value |
|---|---|
| Migrate completed | 2026-12-14 |
| Deploy commit | _(fill after push)_ |
