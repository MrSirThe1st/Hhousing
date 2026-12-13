# Nhood Orbit Core — revised executive summary (post-decision)

**Status:** Planning only. **Do not implement** until Marc approves this revised findings pack, architectural decisions, and implementation sequence.

**Canonical scope:** `/agent/repos/Hhousing/docs/context/white-label-core-pilot.md` (also linked from `project-context.md` / `AGENTS.md`).

**Product:** Continue inside the existing Hhousing (Haraka Property) repository and architecture. Preserve Haraka as an independent brand; enable **Nhood Orbit as a white-label partner** on the same codebase. Limit work to Core modules **01, 02, 03, 04, 07, 10, 18, 20**. Reuse working features and third-party integrations; do not rebuild them.

---

## Decisions already locked (this revision honors them)

| Decision | Implication for the prior audit |
|---|---|
| Stay in Hhousing repo / architecture | No fork, no separate app |
| No dedicated Supabase project as a **prerequisite** | Prior BL-001 “blocker” is **withdrawn** as a gate. Existing production has no real customers; use current env carefully |
| Haraka remains independent; Orbit is white-label partner | White-label / partner tenancy stays in Core scope; do not replace Haraka chrome globally |
| Core pilot scope only | Modules 01/02/03/04/07/10/18/20 in; branded native apps, live MM integrations, offline capture **outside** unless approved. Acceptance still needs **mixed-use + ground-floor retail** demo attributes |
| Reuse existing features & integrations | Tawk, PostHog, PawaPay architecture, org logos, French reports CSV — configure or extend, don’t replace |
| Don’t rebuild working features | Org logo upload, lease create, recurring charges uniqueness, manager currency grouping stay as-is |
| Tawk.to is support (tickets dropped in `0058`) | Prior “rebuild helpdesk” is **outside pilot**; Orbit-branded Tawk **configuration** remains |
| PostHog stays | No analytics replacement; keep product usage analytics distinct from PM/finance reporting |
| Infra via existing services | Backup/restore/monitoring/deploy are **vendor/config + verification**, not a greenfield ops product |
| **Preserve and complete** the existing ledger | No competing finance system; finish posting against `finance_ledger_*` |

---

## Independently re-checked technical findings (code)

| Finding | Classification | Evidence |
|---|---|---|
| Invoices created **after** mark-paid | **Defective** vs issue-then-collect Core script; **Partially implemented** as ops overlay | `markPaymentPaid` → `syncInvoiceForPaidPayment` in `/agent/repos/Hhousing/apps/web-manager/src/api/payments/payment.ts` and `complete-pawapay-deposit.ts` |
| New invoice `total_amount` = payment `amount` | **Defective** for multi-charge periods | `postgres-invoice.repository.ts` insert uses `input.amount` as `$14` (`total_amount`) |
| Invoice apply has **no currency equality / FX** | **Defective** | Same file: finds invoice by lease+period; applies `input.amount` with no `currency_code` check |
| Lease PATCH cannot revise rent/charges | **Partially implemented** (end/status/signing only) | `UpdateLeaseRecordInput` in `tenant-lease-record.types.ts`; SQL in `updateLease` sets only `end_date`, `status`, signing |
| Document uploads call `getPublicUrl` | **Requires verification** for `documents` bucket ACL; maintenance-photos **public by migration** | Upload UIs use `getPublicUrl`; `0045_storage_maintenance_photos_bucket.sql` sets `public = true`. **No in-repo migration** creates/policies the `documents` bucket |
| Ledger schema exists; **no app writers** | **Partially implemented** schema + **Missing** posting service (complete, don’t replace) | `0035_finance_ledger_and_move_out_foundation.sql`; app only `DELETE` on org wipe + `getLatestLedgerEventId` read |
| Tawk.to integrated | **Implemented** + **Configuration required** for Orbit IDs | `tawk-to-widget.tsx`; defaults Haraka property/widget; support email `tickets@haraka.p.tawk.email` |
| PostHog integrated | **Implemented** (product analytics) | `instrumentation-client.ts`, `next.config.ts` rewrites, server capture helpers |

---

## Revised readiness verdict

Still **not Core-demo ready** for the acceptance script in `white-label-core-pilot.md`: issue-then-collect, **partial CDF vs USD with immutable FX history**, rent amend, ledger-true books, CSV import + attachment export, partner white-label beyond org logo, tasks/comms Core subset, reseller+org isolation proof, Orbit Tawk ticket evidence, safe recovery drill, Android/3G + Haraka regression.

**No longer treated as implementation blockers:** dedicated Supabase project; rebuilding tickets; replacing PostHog; building an in-app backup UI; offline capture (optional).

**Pilot can proceed on the existing environment** with synthetic data and safe migrations; never run destructive recovery against production.

---

## Knowledge-file deltas (must not be deferred)

From `docs/context/white-label-core-pilot.md`, previously left optional — now **required** in the plan:

1. Historical FX + partial CDF receipt + reporting currency (not same-currency-only).
2. CSV migration **and** records+attachments export.
3. Module **18 tasks and communications** in Core (not “leave V1-deferred forever”).
4. Mixed-use / ground-floor retail attributes for the 10-unit acceptance seed.
5. Partner **packaging/entitlements** + reseller isolation (≠ platform_admin).
6. Branded invitations/recovery; Haraka direct-brand regression.
7. Android/3G acceptance evidence on operator web.

---

## Proposed architectural decisions (need Marc approval)

1. **Brand / partner model:** Configurable **brands + reseller-scoped organizations** (knowledge-aligned). Exact schema (host map vs `brands`/`partners` table) to approve before migrations. Partner commercial access ≠ `platform_admin`.
2. **Finance:** Complete **finance posting service** on existing `finance_ledger_*`. FX receipts must store original amounts, currencies, applied rate, timestamp, resulting balances.
3. **Invoices / FX:** Issue-before-collect; allocate with FX for partial CDF vs USD; fix lazy total and unguarded apply defects.
4. **Lease amend:** Effective-dated rent/charge amend without rewriting history.
5. **Documents:** Verify `documents` ACL; remediate if public; export attachments for acceptance.
6. **Support / analytics / infra:** Orbit Tawk for helpdesk ticket lifecycle evidence; PostHog for product usage only; vendor backup/recovery runbook (non-destructive).
7. **Isolation:** Org IDOR tests **and** reseller isolation tests after partner model lands.
8. **Portfolio demo model:** Minimal mixed-use / ground-floor retail representation for acceptance seed (not full commercial CAM unless approved).
9. **Tasks/comms:** Core-usable path (re-enable deferred features or scoped substitute) for module 18.

---

## Implementation sequence (approval-gated)

See `04-BACKLOG.md` (`NHO-*`). **Corrected 2026-12-12** — security and ledger before white-label.

1. Approve this pack (gate) — NHO-0, including NHO-55–64 dispositions.
2. **Phase 0** — Infrastructure verification (NHO-1–6), including RLS/privilege bypass implications (NHO-3).
3. **Phase 1** — Security and authorization (NHO-40, NHO-41, NHO-42, NHO-55). MFA/support-impersonation (NHO-56) Outside unless opted in.
4. **Phase 2** — Financial ledger foundation (NHO-20–24): transactional posting, idempotency, reconciliation; expenses on write paths; closure snapshots + move-in/out proration.
5. **Phase 3** — Leases, invoices, FX (NHO-30–36): mandatory ledger dependency on issue; matched/unmatched receipts; FX settlement/precision; arrears aging off page-load.
6. **Phase 4** — White-label and reseller (NHO-10–15, NHO-43 with reseller implementation).
7. **Phase 5** — Remaining Core (NHO-37–39, NHO-47–49, NHO-57, NHO-60).
8. **Phase 6** — Owner reporting (NHO-54): expenses, fees, FX, reporting currency, PDF/CSV, ledger reconcile.
9. **Phase 7** — Localization, performance, third-party config (NHO-44–46, NHO-50–51) + vendor safeguards (NHO-61–63).
10. **Phase 8** — Pilot acceptance (NHO-52, explicit non-circular prerequisites) and Haraka regression (NHO-53, parallel sibling).

---

## Decision needed from Marc before coding

- Approve or amend architectural decisions 1–9 above (FX/export/module 18 are **in** per knowledge file — not optional keep/drop).
- Confirm white-label schema preference: **brands + reseller-scoped orgs** (recommended by knowledge) vs thinner theme-only.
- Confirm Tawk ticket open→close is accepted evidence for “close a support ticket.”
- Confirm minimal mixed-use/retail attributes vs fuller commercial model.
- Confirm NHO-55–64 dispositions in `04-BACKLOG.md` (especially NHO-56 Outside; NHO-58/59/64 merges; NHO-61–63 as safeguards).
- Explicit go-ahead for Phase 0 VERIFY / Phase 1 **security** (migrations still need separate approval). White-label is Phase 4 after security + ledger.
- Note: repo link `white-label-core-backlog.md` is missing; this pack’s `04-BACKLOG.md` is the working plan until that file is added.
