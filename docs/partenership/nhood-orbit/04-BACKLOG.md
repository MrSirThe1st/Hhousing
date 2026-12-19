# Nhood Orbit Core — implementation backlog (revised, approval-gated)

**Phase 0 verified (2026-12-12).** NHO-0 approved for Phase 0 only. Phase 1+ coding still requires Marc go-ahead. See `08-PHASE0_VERIFICATION.md`. Approve architecture with `00-EXECUTIVE_SUMMARY.md`, `07-ARCHITECTURAL_DECISIONS.md`, and `05-IMPLEMENTATION_PLAN.md`.

**Scope source:** `docs/context/white-label-core-pilot.md` (modules 01, 02, 03, 04, 07, 10, 18, 20). Repo link `white-label-core-backlog.md` is missing — this file remains the working plan.

**Revision (2026-12-12):** Resequenced phases so security and ledger foundations precede white-label; strengthened finance/security/IO task definitions; assessed NHO-55–64 against requirements and audit evidence (merge / verify / safeguard / outside).

Work types: **NEW** | **DEFECT** | **ADJUST** | **CONFIG** | **VERIFY** | **ACCEPT**

Specialists: **security-auditor** | **backend-specialist** | **finance-auditor** | **web-specialist** | **mobile-specialist** | **qa-reviewer** | **ops/vendor** (runbooks; not a product build)

---

## Gate

| ID | Item | Type | Depends on | Status |
|---|---|---|---|---|
| NHO-0 | **Marc approval** of architecture (brands + reseller-scoped orgs), Tawk-as-ticket evidence, minimal mixed-use/retail model, this backlog sequence, and NHO-55–64 dispositions | — | — | **Done** (2026-12-12) — Phase 0 authorized |

No coding / migrations / production config without NHO-0 (+ separate migration approval when schema changes). **Phase 1+ coding still requires Marc go-ahead after this Phase 0 report.**

---

## Phase 0 — Approval and infrastructure verification

| ID | Type | Priority | Depends on | Covers | Specialist | Status |
|---|---|---|---|---|---|---|
| NHO-1 | VERIFY | P0 | NHO-0 | REQ-DOC-03 | security-auditor + ops/vendor | **Done** — `documents` **public**; NHO-40 required |
| NHO-2 | VERIFY + CONFIG | P0 | NHO-0 | scenario 10; REQ-INF-03/04 | ops/vendor + qa-reviewer | **Partial** — runbook in place; dashboard drill/retention open |
| NHO-3 | VERIFY | P0 | NHO-0 | REQ-SEC-04/05; REQ-API-02 | security-auditor | **Done** — RLS on; `postgres` bypasses RLS; server auth primary |
| NHO-4 | VERIFY + CONFIG | P2 | NHO-0 | REQ-ANL-01 vs module 20 | web-specialist | **Done** — PostHog ≠ module 20 |
| NHO-5 | VERIFY | P2 | NHO-0 | documented interfaces; REQ-API-01 assess | backend-specialist | **Done** — internal notes; OpenAPI Outside |
| NHO-6 | VERIFY | P2 | NHO-0 | bank/MM assess-only | backend-specialist | **Done** — PawaPay reuse; live MM Outside |

**Phase 0 evidence:** `08-PHASE0_VERIFICATION.md` · backup runbook: `runbooks/vendor-backup-restore.md`

### NHO-1 — Documents bucket ACL verification

- **Description:** Inspect live Supabase Storage `documents` bucket public flag and Storage policies. Record evidence (screenshots / policy dumps). Do not remediate in this task.
- **Dependencies:** NHO-0
- **Priority:** P0
- **Acceptance criteria:** Written verdict: public / private / mixed; policies listed; whether signed/auth download is required (feeds NHO-40).
- **Verification:** Runtime Storage dashboard inspection; cite project ref without exposing secrets.
- **Specialist:** security-auditor (+ ops/vendor access)
- **Status (2026-12-12):** **Done.** Project `limhbsmlftgiaqxpoxkf`. Live `documents.public=true`; unauthenticated public object `HEAD` → 200; policies = authenticated insert/update only (no object SELECT). App uses `getPublicUrl` only. **Signed/auth download required → NHO-40 P0.** Details: `08-PHASE0_VERIFICATION.md`.

### NHO-2 — Vendor backup / PITR + non-destructive restore drill

- **Description:** Confirm vendor backup/PITR settings; document a **non-destructive** restore drill. Never destroy production. Fold monitoring/uptime/incident-alert **vendor** posture assessment here (see NHO-61 disposition) and deploy/rollback/secrets hygiene checklist pointers (see NHO-62 disposition).
- **Dependencies:** NHO-0
- **Priority:** P0
- **Acceptance criteria:** Runbook exists; drill evidence recorded without destructive prod actions; backup retention window noted; vendor monitoring/alert contacts noted or gap logged as recommended safeguard.
- **Verification:** Vendor dashboard + documented dry-run; qa-reviewer signs evidence pack entry.
- **Specialist:** ops/vendor + qa-reviewer
- **Status (2026-12-12):** **Partial.** Runbook: `runbooks/vendor-backup-restore.md`. WAL signals (`wal_level=logical`, `archive_mode=on`) verified read-only. **Open:** dashboard PITR retention window, clone restore evidence, vendor alert contacts (gap logged). Does **not** block Phase 1.

### NHO-3 — Data API / RLS / privilege posture (strengthened)

- **Description:** Verify Data API exposure and applied RLS on the current project. Explicitly document: (1) database role privileges used by the app (`pg` connection), (2) implications of **server-side authorization as the primary control** when the DB role can bypass RLS, (3) which surfaces (if any) hit Supabase client with anon/authenticated keys vs service role. Do not claim RLS alone protects org data if the BFF bypasses it.
- **Dependencies:** NHO-0
- **Priority:** P0 (elevated from P1 — security phase prerequisite)
- **Acceptance criteria:** Written posture: RLS applied state; bypass implications; required follow-ups for Phase 1 (NHO-40/42/55) without inventing unproven defects.
- **Verification:** SCI of connection/auth helpers + Runtime project settings; security-auditor note.
- **Specialist:** security-auditor
- **Status (2026-12-12):** **Done.** Live `postgres` role `rolbypassrls=true`; core tables RLS-enabled with org SELECT policies; Data API reachable (JWT/RLS); publishable vs service-role split documented. Phase 1: BFF-first IDOR (NHO-42) + server RBAC/webhook polish (NHO-55).

### NHO-4 — PostHog vs module 20 boundary

- **Description:** Confirm PostHog remains product-usage only; owner/finance reports stay on module 20 paths (NHO-24/54), not PostHog.
- **Dependencies:** NHO-0
- **Priority:** P2
- **Acceptance criteria:** Config/docs state the boundary; no plan to replace PostHog or to use it as finance SoT.
- **Verification:** Config review + SCI of capture helpers.
- **Specialist:** web-specialist
- **Status (2026-12-12):** **Done.** Boundary met in docs (L7) and code; finance/owner report paths have no PostHog dependency.

### NHO-5 — Documented interfaces assessment

- **Description:** Assess whether CSV migration / partner ops need documented interfaces (OpenAPI only if required). Assess-only unless Marc expands scope.
- **Dependencies:** NHO-0
- **Priority:** P2
- **Acceptance criteria:** Written recommend: none / internal notes / OpenAPI subset; no greenfield API product by default (aligns matrix: REQ-API-01 Outside unless required).
- **Verification:** Review NHO-39/47 needs + partner ops.
- **Specialist:** backend-specialist
- **Status (2026-12-12):** **Done.** Recommend **internal notes** for NHO-39/47 formats; OpenAPI / partner public API Outside; REQ-API-03 rate limiting Outside.

### NHO-6 — Bank / MM interface assessment

- **Description:** Assess Orange, Airtel, M-Pesa, Afrimoney, PawaPay interfaces. **No live integration** unless separately approved.
- **Dependencies:** NHO-0
- **Priority:** P2
- **Acceptance criteria:** Assess memo; PawaPay architecture reuse noted; live wiring remains Outside.
- **Verification:** SCI of existing PawaPay path + vendor docs.
- **Specialist:** backend-specialist
- **Status (2026-12-12):** **Done.** PawaPay architecture reusable (sandbox-gated); Orange/Airtel/M-Pesa via aggregator codes; Afrimoney + bank collection Outside; live wiring Outside pending separate approve (NHO-51).

---

## Phase 1 — Security and authorization

**Phase 1 closed 2026-12-14.** Evidence: `09-PHASE1_EVIDENCE.md`. Storage: `0069`/`0067`/`0068`/`0070` applied. NHO-2 remains Partial. WhatsApp App Secret deferred. Phase 2 requires Marc go-ahead.

| ID | Type | Priority | Depends on | Covers | Specialist | Status |
|---|---|---|---|---|---|---|
| NHO-40 | DEFECT + ADJUST | **P0** | NHO-1 | REQ-DOC-03 | security-auditor + backend-specialist | **Closed** — private docs + `0070` org-scoped public-media writes |
| NHO-41 | VERIFY + maybe ADJUST | P1 | NHO-0, NHO-3 | module 07/10 | security-auditor | **Closed** — `0068` applied; photos private |
| NHO-42 | ACCEPT + maybe DEFECT | P0 | NHO-0, NHO-3 | scenario 7 org; REQ-SEC-01/07 | security-auditor + qa-reviewer | **Closed** — IDOR suite + payment/expense SQL org joins |
| NHO-55 | VERIFY + ADJUST | P1 | NHO-3 | REQ-API-02; REQ-SEC-03/04; webhook polish | security-auditor + backend-specialist | **Closed code; WhatsApp secret deferred** — HMAC preserved |

### NHO-40 — Private documents + signed/auth download

- **Description:** If NHO-1 confirms public/`getPublicUrl` risk: switch to private bucket + signed or authenticated download. Preserve authorization gates on every download path.
- **Dependencies:** NHO-1
- **Priority:** **P0** — NHO-1 confirmed `documents` public CDN (unauth `HEAD` 200)
- **Acceptance criteria:** Unauthorized URL cannot read org documents; authorized operator/tenant download works; no silent public CDN for Core docs.
- **Verification:** Automated auth-failure tests + manual signed URL check.
- **Specialist:** security-auditor + backend-specialist (+ web-specialist for UI)
- **Status (2026-12-14):** **Closed.** Auth downloads/`0067`/`0069` live. `0070` applied and verified (anon read OK; anon write denied; own-org upload OK; cross-org upload/delete denied; own avatar OK).

### NHO-41 — Maintenance-photos public policy for Core

- **Description:** Explicit Core decision on `maintenance-photos` (`0045` public). Accept public with documented risk, or remediate to private + auth download. Do not silently leave undecided.
- **Dependencies:** NHO-0; informed by NHO-3
- **Priority:** P1
- **Acceptance criteria:** Written decision + matching config/code; acceptance script knows expected behavior.
- **Verification:** Migration/policy SCI + Runtime check.
- **Specialist:** security-auditor
- **Status (2026-12-13):** **Done in production.** Remediate decision executed; `0068` applied/synced; maintenance-photos private.

### NHO-42 — Two-org IDOR tests (+ fixes)

- **Description:** Prove organization isolation with two-org IDOR tests across Core write/read surfaces. Fix confirmed leaks. Complements NHO-55 RBAC/API checks; does not replace reseller tests (NHO-43).
- **Dependencies:** NHO-0; NHO-3 posture note
- **Priority:** P0
- **Acceptance criteria:** Tests fail on cross-org access; critical Core routes covered; defects fixed or explicitly waived with Marc approval.
- **Verification:** Automated IDOR suite; security-auditor review.
- **Specialist:** security-auditor + qa-reviewer
- **Status (2026-12-13):** **Done.** No confirmed cross-org BFF leak; IDOR route suite; `createPayment`/`createExpense` SQL org-join hardening landed.

### NHO-55 — API authorization, RBAC, webhook authentication (and rate limiting disposition)

- **Description:** **Pilot-relevant:** verify/fix server-side authorization and RBAC gaps called out in the matrix (e.g. empty team-functions write allowance; per-handler consistency) and known webhook auth polish (e.g. unsigned WhatsApp POST). **Not Missing:** operator/tenant/admin/cron/PawaPay auth paths already **Implemented** (REQ-API-02). **Rate limiting (REQ-API-03):** Outside unless partner public API is approved (NHO-5); record as recommended safeguard only.
- **Dependencies:** NHO-3
- **Priority:** P1
- **Acceptance criteria:** Documented gap list with evidence; critical ADJUSTs landed or waived; rate limiting explicitly Outside or scheduled only if NHO-5 expands API scope; no claim that working auth is Missing.
- **Verification:** SCI + targeted auth-failure tests; security-auditor sign-off.
- **Specialist:** security-auditor + backend-specialist
- **Status (2026-12-14):** **Done code in production.** Empty-function PM fail-closed; units `MANAGE_PROPERTIES`; WhatsApp POST HMAC **preserved** (unsigned → 401). **Deferred:** Meta App Secret not yet available — set `WHATSAPP_APP_SECRET` in Vercel when provided (do not weaken HMAC). Rate limiting + MFA Outside.

**Phase 1 note — NHO-56 (MFA / controlled technical support access):** See [NHO-55–64 coverage assessment](#nho-5564-coverage-assessment). **Outside Core pilot** unless Marc opts in (matrix: REQ-SUP-03 Outside; MFA not an acceptance-script requirement). Do not schedule as Missing Core functionality.

---

## Phase 2 — Financial ledger foundation

**Phase 2 ledger-primary cutover completed 2026-12-14.** Evidence: `10-PHASE2_EVIDENCE.md`. Migrations `0071` + `0072` applied; historical backfill **1154** rows reconciled. Reports are ledger-primary. NHO-2 remains Partial. WhatsApp deferred. Phase 3: `11-PHASE3_EVIDENCE.md` (`0073`–`0079` applied).

| ID | Type | Priority | Depends on | Covers | Specialist | Status |
|---|---|---|---|---|---|---|
| NHO-20 | NEW | P0 | NHO-0; schema approval if any | REQ-LS-13; finance-controls | backend-specialist + finance-auditor | **Done** — posting + `0071`/`0072` catalog + idempotency |
| NHO-21 | ADJUST | P0 | NHO-20 | modules 03/04; expenses | backend-specialist + finance-auditor | **Done** — transactional posts; NHO-32 void slice for expense/cancel |
| NHO-22 | DEFECT + ADJUST | P0 | NHO-20 | REQ-LS-06 | finance-auditor + backend-specialist | **Done** — liability posts + backfill; never revenue |
| NHO-23 | ADJUST | P0 | NHO-20, NHO-22 | REQ-LS-01/10; closure | finance-auditor + backend-specialist | **Done** — shared proration; completion snapshot+hash+boundary |
| NHO-24 | ADJUST | P1 | NHO-20 | module 20; REQ-OWN-07 | backend-specialist + finance-auditor | **Done (ledger-primary)** — manager/owner money from ledger |

### NHO-20 — Finance posting service (strengthened)

- **Description:** Implement the canonical posting service on existing `finance_ledger_*`. Must support **transactional posting**, **idempotency** keys/guards, and **reconciliation tests** (ops projection vs ledger). No competing ledger.
- **Dependencies:** NHO-0; separate schema approval if DDL needed
- **Priority:** P0
- **Acceptance criteria:** Shared package service posts charge/payment/liability/adjustment; duplicate post rejected or no-ops safely; reconciliation tests cover happy path + at least one failure; finance-controls invariants documented in tests.
- **Verification:** Unit/integration tests; finance-auditor review.
- **Specialist:** backend-specialist + finance-auditor
- **Status (2026-12-14):** **Done.** Domain mapping + `FinanceLedgerRepository`; `0071`/`0072` applied; historical backfill reconciled.

### NHO-21 — Wire all applicable financial write paths (strengthened)

- **Description:** Route create-lease charges, recurring generation, mark-paid, void/adjust, deposit in/out, **and expense (and other applicable financial write) paths** through the posting service. No bypass writers for Core money movement.
- **Dependencies:** NHO-20
- **Priority:** P0
- **Acceptance criteria:** Inventory of financial write paths; each Core path posts via service or is explicitly Out-of-scope with rationale; tests prove posting on create / recurring / mark-paid / expense (as applicable).
- **Verification:** SCI inventory + tests; finance-auditor review.
- **Specialist:** backend-specialist + finance-auditor
- **Status (2026-12-14):** **Done.** Transactional posts on Core paths; expense update/delete void/repost; payment cancel+void helper brought forward from NHO-32. See `10-PHASE2_EVIDENCE.md`.

### NHO-22 — Deposit liability in/out

- **Description:** Deposits are liabilities only — never operational revenue. Fix defective deposit-as-charge behavior.
- **Dependencies:** NHO-20
- **Priority:** P0
- **Acceptance criteria:** Deposit in/out posts as liability_movement; reports do not treat deposit as rent revenue; reconciliation check passes.
- **Verification:** Finance tests + finance-auditor review.
- **Specialist:** finance-auditor + backend-specialist
- **Status (2026-12-14):** **Done.** Mapper + refund posts + backfilled `deposit_received`; retention-as-revenue deferred.

### NHO-23 — Closure snapshots + move-in/move-out proration (strengthened)

- **Description:** Align move-out close with ledger closure rules: immutable **closure snapshots** bounded by `closure_ledger_event_id` (not timestamp-only); shared **move-in and move-out proration** via single proration service. Termination/finance-close aspects of lease end are covered here (see NHO-64 merge).
- **Dependencies:** NHO-20, NHO-22
- **Priority:** P0 (elevated — foundation for safe close)
- **Acceptance criteria:** Snapshot + boundary id + hash stored; immutable after closure; move-in/out proration uses shared service; closed move-out has complete settlement state per finance-controls.
- **Verification:** Finance tests for closure + proration; finance-auditor review.
- **Specialist:** finance-auditor + backend-specialist
- **Status (2026-12-14):** **Done (code).** `calculateMonthlyProrationForEnd`; V1 completion persists snapshot/hash/boundary; legacy close routes remain FEATURE_DISABLED; empty-ledger null boundary documented.

### NHO-24 — Owner/manager balances from ledger

- **Description:** Derive owner/manager balances from ledger (or dual-run reconcile until cutover). Feeds NHO-54.
- **Dependencies:** NHO-20
- **Priority:** P1
- **Acceptance criteria:** Dual-run or ledger-primary balances with documented reconcile; no silent mixed SoT in Core reports path.
- **Verification:** Reconcile tests; finance-auditor review.
- **Specialist:** backend-specialist + finance-auditor
- **Status (2026-12-14):** **Done (ledger-primary).** Manager/owner collected income and expense/deposit KPIs read `finance_ledger_entries`; no silent payments fallback. Feeds NHO-54.

---

## Phase 3 — Leases, invoices and FX

**Phase 3 completed 2026-12-14 (migrate + deploy).** Evidence: `11-PHASE3_EVIDENCE.md`. Migrations `0073`–`0079` **applied** on production; no money-modifying historical backfill required. NHO-2 remains Partial. WhatsApp deferred.

**Phase 4 foundation live (schema `0080`/`0081` + app).** Evidence: `12-PHASE4_EVIDENCE.md`. NHO-12 Partial.

**Phase 4B in progress (2026-12-16):** reseller onboarding/autonomy **code ready**; migration `0084` prepared **not applied**; no Phase 4B deploy. Evidence: `13-PHASE4B_EVIDENCE.md`. Phase 5 not started.

| ID | Type | Priority | Depends on | Covers | Specialist | Status |
|---|---|---|---|---|---|---|
| NHO-30 | NEW + DEFECT | P0 | **NHO-20** (mandatory where posting required) | scenario 2; REQ-COL-01 | backend-specialist + finance-auditor | **Done** |
| NHO-31 | DEFECT | P0 | NHO-30, NHO-20 | REQ-COL-01/02/04/09 | backend-specialist + finance-auditor | **Done** |
| NHO-32 | DEFECT | P1 | NHO-30, NHO-20 | REQ-COL-03/07 | backend-specialist + finance-auditor | **Done** |
| NHO-33 | NEW + DEFECT | P0 | NHO-20, NHO-31 | scenario 3; REQ-FX-* | backend-specialist + finance-auditor | **Done** |
| NHO-34 | ADJUST / NEW | P0 | NHO-0; posts via NHO-20 | scenario 1; REQ-LS-02/07/08/12 | backend-specialist + finance-auditor | **Done** |
| NHO-35 | ADJUST | P1 | NHO-30 recommended | scenario 4; REQ-COL-06 | backend-specialist | **Done** |
| NHO-36 | ADJUST | P2 | — | REQ-PAY-03 | backend-specialist + web-specialist | **Done** |

### NHO-30 — Issue-before-collect USD invoice (strengthened)

- **Description:** Issue period invoices from lease rent + charge schedule **before** collection. Where posting is required, **ledger posting via NHO-20 is mandatory** (not optional preference).
- **Dependencies:** **NHO-20** (hard)
- **Priority:** P0
- **Acceptance criteria:** Operator can issue USD invoice for a period with no payment yet; invoice totals from schedule not from a later payment; ledger reflects issued charge when posting rules require it.
- **Verification:** Acceptance scenario 2 + tests; finance-auditor review.
- **Specialist:** backend-specialist + finance-auditor
- **Status (2026-12-14):** **Done.** Issue + per-line categories + legacy link + concurrent advisory lock; `0073+` applied. See `11-PHASE3_EVIDENCE.md`.

### NHO-31 — Matched/unmatched receipts, allocation, duplicates (strengthened)

- **Description:** Fix lazy sync totals; allocate receipts to issued invoices. Cover **matched and unmatched receipts**, **partial allocations**, **duplicate prevention**, and harden apply (currency rules deferred to NHO-33 where FX applies).
- **Dependencies:** NHO-30, NHO-20
- **Priority:** P0
- **Acceptance criteria:** Mark-paid allocates to issued invoice; partial allocate leaves remaining balance; unmatched receipt is visible/handled; duplicate apply prevented; wrong `total_amount = payment amount` defect gone.
- **Verification:** Defect regression tests; finance-auditor review.
- **Specialist:** backend-specialist + finance-auditor
- **Status (2026-12-14):** **Done.** Allocate/unmatched/partial/duplicate; `0079` allocation_status live. See `11-PHASE3_EVIDENCE.md`.

### NHO-32 — Corrections, reversals, void/credit consistency (strengthened)

- **Description:** Void/credit consume consistency; **corrections and reversals** unwind payment applications and ledger posts correctly (no double vision AR).
- **Dependencies:** NHO-30, NHO-20
- **Priority:** P1
- **Acceptance criteria:** Void/credit paths leave invoice + payment + ledger consistent; reversal/correction test cases pass.
- **Verification:** Finance tests; finance-auditor review.
- **Specialist:** backend-specialist + finance-auditor
- **Status (2026-12-14):** **Done.** Void retains FX applications; reverse uses converted_amount; Phase 2 expense/cancel helpers reused. See `11-PHASE3_EVIDENCE.md`.

### NHO-33 — Historical FX (strengthened)

- **Description:** Rate book with **manual exchange rates**; **settlement policy** for partial CDF vs USD; **exchange differences** via ledger; **precision/rounding** rules; store originals, currencies, applied rate, timestamp, resulting balances, reporting currency; immutable history; correct **receipt/report presentation**.
- **Dependencies:** NHO-20, NHO-31
- **Priority:** P0
- **Acceptance criteria:** Scenario 3 passes; gain/loss posted; mixed-currency owner/manager presentation safe; rounding documented and tested.
- **Verification:** Scenario 3 + FX unit tests; finance-auditor review.
- **Specialist:** backend-specialist + finance-auditor (+ web-specialist for receipt UI)
- **Status (2026-12-14):** **Done.** Rate book + snapshots live (`0074`–`0076`); ordinary convert does not auto-post G/L. See `11-PHASE3_EVIDENCE.md`.

### NHO-34 — Lease economic amend + recurring charge amendments (strengthened)

- **Description:** Effective-dated rent/charge amend without rewriting history. Include **recurring charge amendments** with **historical invoice preservation** (past invoices/payments/ledger untouched).
- **Dependencies:** NHO-0; posts via NHO-20 when financial impact requires posting
- **Priority:** P0
- **Acceptance criteria:** Scenario 1 amend works; future charges use new terms; past invoices preserved; no silent rewrite of historical financials (REQ-LS-12).
- **Verification:** Scenario 1 + history integrity tests; finance-auditor review.
- **Specialist:** backend-specialist + finance-auditor
- **Status (2026-12-14):** **Done.** `lease_economic_terms` live (`0077`). See `11-PHASE3_EVIDENCE.md`.

### NHO-35 — Arrears aging independent of page visits (strengthened)

- **Description:** Explicit **arrears aging** (buckets) and **processing independent of page visits** (job/cron or equivalent — not only on payments page load).
- **Dependencies:** NHO-30 recommended for issued-invoice SoT
- **Priority:** P1
- **Acceptance criteria:** Aging available for collections/owner statement; refresh runs without requiring an operator to open a page.
- **Verification:** Job/cron test or scheduled path evidence; scenario 4.
- **Specialist:** backend-specialist (+ qa-reviewer)
- **Status (2026-12-14):** **Done (code).** Internal cron `update-overdue` + invoice arrears aging API. See `11-PHASE3_EVIDENCE.md`.

### NHO-36 — Payment method/channel

- **Description:** Add payment method/channel if required for receipt evidence.
- **Dependencies:** —
- **Priority:** P2
- **Acceptance criteria:** Receipt/evidence shows method when Core script requires it; or waived with evidence that scenario does not need it.
- **Verification:** UI/API SCI + optional acceptance note.
- **Specialist:** backend-specialist + web-specialist
- **Status (2026-12-14):** **Done.** Optional `paymentMethod` live (`0078`). See `11-PHASE3_EVIDENCE.md`.

---

## Phase 4 — White-label and reseller architecture

**Distinguish:** Implemented (code) / Deployed (prod schema or app) / Acceptance-verified (scenario evidence). See `12-PHASE4_EVIDENCE.md`.

| ID | Type | Priority | Depends on | Covers | Specialist | Status |
|---|---|---|---|---|---|---|
| NHO-10 | NEW | P0 | NHO-0 | REQ-WL-01, REQ-RSL-01 | backend-specialist + web-specialist | **Implemented + schema deployed**; app deploy in flight; accept Partial |
| NHO-11 | ADJUST | P0 | NHO-10 | white-label surfaces | web-specialist + backend-specialist | **Implemented**; app deploy in flight; accept Partial |
| NHO-12 | CONFIG + ACCEPT | P0 | NHO-10 or env interim | scenario 9 | web-specialist + ops/vendor | **Partial** — code ready; Orbit Tawk IDs + scenario 9 **not** verified |
| NHO-13 | NEW | P0 | NHO-10 | REQ-RSL-02/03/06 | backend-specialist + security-auditor | **Implemented + schema seed**; accept Partial (`reseller_admins` empty) |
| NHO-14 | NEW | P0 | NHO-10 | packaging/entitlements | backend-specialist | **Implemented + package seed**; app deploy in flight; accept Partial |
| NHO-15 | NEW / ADJUST | P1 | NHO-13, NHO-14 | REQ-RSL-07 | backend-specialist + web-specialist | **Implemented**; accept Partial |
| NHO-43 | ACCEPT | P0 | NHO-13 (**with** implementation) | scenario 7 reseller; REQ-SEC-02/07 | security-auditor + qa-reviewer | **Automated Implemented**; live scenario 7 accept Partial |

### NHO-10 — Configurable brands + reseller-scoped organizations

- **Description:** Brands + reseller-scoped orgs; keep Haraka direct-brand. Schema choice per architectural decisions (recommended brands/partners + host map).
- **Dependencies:** NHO-0 (+ migration approval)
- **Priority:** P0
- **Acceptance criteria:** Orbit brand selectable without removing Haraka; org can associate to partner; architecture matches approved option.
- **Verification:** SCI + smoke on two brands; security-auditor glances at tenancy model.
- **Specialist:** backend-specialist + web-specialist
- **Status (2026-12-14):** **Implemented + schema deployed** (`0080`). Strict host allowlist live in DB. App revision deploy in flight. Acceptance Partial until post-deploy brand smoke.

### NHO-11 — Brand surfaces (login, invites/recovery, email, reports)

- **Description:** Apply brand on login/workspace, invitations/recovery, emails, reports/receipts. Reuse org logo upload — do not rebuild.
- **Dependencies:** NHO-10
- **Priority:** P0
- **Acceptance criteria:** Orbit and Haraka surfaces correct; invite/recovery branded; receipts/emails use brand tokens.
- **Verification:** Manual brand checklist; qa-reviewer evidence.
- **Specialist:** web-specialist + backend-specialist
- **Status (2026-12-14):** **Implemented**; app deploy in flight; acceptance Partial.

### NHO-12 — Orbit Tawk helpdesk evidence

- **Description:** Orbit Tawk property/widget + support email; evidence path for ticket open→close. Do not rebuild `support_tickets`.
- **Dependencies:** NHO-10 or env interim
- **Priority:** P0
- **Acceptance criteria:** Scenario 9 evidence captured on Orbit-branded Tawk.
- **Verification:** ACCEPT evidence pack.
- **Specialist:** web-specialist + ops/vendor
- **Status (2026-12-14):** **Partial.** Widget brand-aware; `brand_orbit_synthetic.tawk_*` null; scenario 9 **not** acceptance-verified.

### NHO-13 — Partner provisioning (≠ platform_admin)

- **Description:** Partner provisioning / org association; partner admin ≠ platform_admin; suspend scoped to partner.
- **Dependencies:** NHO-10
- **Priority:** P0
- **Acceptance criteria:** Partner cannot act as unrestricted platform admin; suspend scoped; sibling customers not manageable cross-partner.
- **Verification:** Authz tests; security-auditor review.
- **Specialist:** backend-specialist + security-auditor
- **Status (2026-12-14):** **Implemented** (+ synthetic reseller seed). Live accept Partial until reseller admin granted and provision/fulfill smoked.

### NHO-14 — Partner packaging / entitlements

- **Description:** Commercial modules/plans as partner controls (not only platform usage billing).
- **Dependencies:** NHO-10
- **Priority:** P0
- **Acceptance criteria:** Partner can package/entitle customer orgs per approved model.
- **Verification:** SCI + smoke; qa-reviewer.
- **Specialist:** backend-specialist
- **Status (2026-12-14):** **Implemented** + Core Pilot package/entitlements seeded; API path gates in code; accept Partial pending post-deploy smoke.

### NHO-15 — Partner usage / commercial account reporting

- **Description:** Partner-scoped usage / commercial account reporting.
- **Dependencies:** NHO-13, NHO-14
- **Priority:** P1
- **Acceptance criteria:** Partner sees only own customer usage; no cross-partner leakage.
- **Verification:** Isolation-minded tests; security-auditor spot-check.
- **Specialist:** backend-specialist + web-specialist
- **Status (2026-12-14):** **Implemented**; accept Partial.

### NHO-43 — Reseller isolation tests with implementation (strengthened)

- **Description:** **Reseller isolation tests accompany reseller implementation** (NHO-13) — not deferred to a late-only acceptance bolt-on. Sibling customers invisible across partners.
- **Dependencies:** NHO-13 (tests land with or immediately after provisioning)
- **Priority:** P0
- **Acceptance criteria:** Automated reseller isolation suite green; scenario 7 reseller evidence.
- **Verification:** ACCEPT + security-auditor review.
- **Specialist:** security-auditor + qa-reviewer
- **Status (2026-12-14):** Automated suite **Implemented** (green). Live scenario 7 evidence **Partial** (capture when reseller admin + Orbit host config permit). Extended in Phase 4B with invitation IDOR cases (R12/R13).

---

## Phase 4B — Reseller onboarding and autonomy

Extends Phase 4; does not replace brands/resellers/entitlements. See `13-PHASE4B_EVIDENCE.md`. **No migrate/deploy without Marc approval.**

| ID | Type | Priority | Depends on | Covers | Specialist | Status |
|---|---|---|---|---|---|---|
| NHO-70 | NEW | P0 | NHO-10 | host→reseller attribution; registration modes | backend-specialist | **Implemented** (code + `0084`); not deployed |
| NHO-71 | ADJUST | P0 | NHO-70 | Orbit public registration; Haraka preserved | backend + web | **Implemented**; not deployed |
| NHO-72 | NEW | P0 | NHO-70, NHO-14 | reseller activation invitations | backend + web | **Implemented**; not deployed |
| NHO-73 | ADJUST | P0 | NHO-13, NHO-72 | reseller-autonomous activate; platform exceptional fulfill | backend-specialist | **Implemented**; not deployed |
| NHO-74 | NEW | P0 | NHO-10, NHO-13 | Nhood operating org + workspace separation | backend + web | **Implemented** (seed in `0084` + switcher); not deployed |
| NHO-75 | ACCEPT | P0 | NHO-71–74 | Phase 4B isolation/regression | security + qa | **Automated Implemented**; live accept pending |
| NHO-76 | ACCEPT | P1 | NHO-75 | evidence pack | qa-reviewer | **Stub** `13-PHASE4B_EVIDENCE.md` |

### NHO-70 — Host/reseller attribution + registration policies

- **Description:** Trusted host→reseller attribution (`brand_hosts.reseller_id` / unique brand reseller / primary_reseller_id); `customer_registration_mode` on resellers.
- **Status (2026-12-16):** **Implemented** in repo (`0084` + `resolveResellerAttribution`). Not applied/deployed.

### NHO-71 — Orbit brand-aware public registration

- **Description:** When mode allows, Orbit self-serve creates customer org with reseller_id + default package. Haraka direct flow unchanged; existing Haraka orgs not transferred.
- **Status (2026-12-16):** **Implemented** (create-account + signup/login gating). Not deployed.

### NHO-72 — Reseller customer activation invitations

- **Description:** Secure expiring single-use links; brand-aware `/activate`; link existing auth users without duplicates.
- **Status (2026-12-16):** **Implemented**. Not deployed.

### NHO-73 — Reseller-autonomous provision

- **Description:** Standard invite activation without platform_admin; retain platform fulfill for exceptional provisioning_requests.
- **Status (2026-12-16):** **Implemented**. Not deployed.

### NHO-74 — Nhood operating org + workspace separation

- **Description:** Dedicated `org_kind=reseller_operating` workspace; reseller_admin does not auto-access customer ops/finance; dual-hat workspace switcher.
- **Status (2026-12-16):** **Implemented** (seed + switcher). Not deployed.

### NHO-75 — Phase 4B isolation / regression tests

- **Description:** Invite brand mismatch, cross-reseller revoke, public-reg policy, Haraka regression, maintenance allowlist.
- **Status (2026-12-16):** Automated **Implemented**; live smoke after migrate/deploy.

### NHO-76 — Phase 4B evidence pack

- **Description:** `13-PHASE4B_EVIDENCE.md` with implemented/deployed/acceptance-verified layers.
- **Status (2026-12-16):** Stub written; fill after migrate/deploy.

---

## Phase 5 — Remaining Core functionality

| ID | Type | Priority | Depends on | Covers | Specialist |
|---|---|---|---|---|---|
| NHO-37 | NEW / ADJUST | P0 | NHO-0 | module 01; acceptance seed | backend-specialist + web-specialist |
| NHO-38 | CONFIG + ACCEPT | P1 | NHO-37, NHO-10 | acceptance | qa-reviewer + backend-specialist |
| NHO-39 | NEW | P0 | NHO-0 | REQ-IO-01 | backend-specialist |
| NHO-47 | NEW | P0 | NHO-40 recommended | scenario 8; REQ-IO-02 | backend-specialist + security-auditor |
| NHO-48 | ADJUST / NEW | P0 | NHO-0 | module 18 | web-specialist + backend-specialist |
| NHO-49 | ADJUST + ACCEPT | P1 | — | scenario 6; module 07 | web-specialist + qa-reviewer |
| NHO-57 | VERIFY + ACCEPT | P1 | NHO-37 | modules 01/02 | qa-reviewer + web-specialist |
| NHO-60 | VERIFY + ADJUST | P2 | NHO-0 | REQ-IO-03; retention/deletion/portability (technical) | backend-specialist + security-auditor |

### NHO-37 — Minimal mixed-use / ground-floor retail attributes

- **Description:** Minimal attributes for 10-unit acceptance seed (not full CAM/NNN).
- **Status (2026-12-19):** `0085` applied on project `limhbsmlftgiaqxpoxkf`. Production smoke created a `mixed_use` property and a `retail` unit on `seed_org_01`. Manual acceptance still open.
- **Dependencies:** NHO-0
- **Priority:** P0
- **Acceptance criteria:** Seed model can represent mixed-use + ground-floor retail without commercial CAM scope creep.
- **Verification:** Schema/UI SCI + seed dry description.
- **Specialist:** backend-specialist + web-specialist

### NHO-38 — Synthetic French demo seed

- **Description:** Safe, non-destructive French 10-unit mixed-use building seed.
- **Status (2026-12-18):** Procedure verified twice on a disposable local database (`PHASE5_DEMO_INSERTED`, then `PHASE5_DEMO_ALREADY_PRESENT`; 10 units, one retail, `mixed_use`). Production and the Orbit demonstration database were not seeded.
- **Dependencies:** NHO-37, NHO-10
- **Priority:** P1
- **Acceptance criteria:** Seed runnable on synthetic data; no prod wipe; French labels usable in demo.
- **Verification:** Seed run on non-prod/synthetic; qa-reviewer.
- **Specialist:** qa-reviewer + backend-specialist

### NHO-39 — CSV migration import (strengthened)

- **Description:** CSV templates/import for Core entities with **opening balances**, **validation**, **duplicate detection**, and **import error reporting**. Opening receivables are issued invoices so existing allocation can collect them.
- **Status (2026-12-19):** `0086` applied. Production import `phase5-smoke-20261219-a` committed and replayed. After `e15977c`, mark-paid collected payment `pay_1797663502012_h62x7rvf_nak5`, invoice `inv_5486fb5ffdf443ba998b12e58e3f4743` is paid for USD 25, and one `tenant_payment` credit posted. A second mark-paid did not add another credit. New receivable imports store the issued invoice id. The earlier smoke import key still points at the unused generated id.
- **Dependencies:** NHO-0
- **Priority:** P0
- **Acceptance criteria:** Templates documented; invalid rows reported; duplicates detected; opening balances importable where Core finance requires; no silent partial success without report.
- **Verification:** Import fixture tests; finance-auditor review if balances post.
- **Specialist:** backend-specialist (+ finance-auditor if ledger opens)

### NHO-47 — Export records + attachments (strengthened)

- **Description:** Structured export package of records **and** attachments with **secure downloads** and **record relationship preservation** (IDs/links between entities and files intact). Includes financial records. Over-cap requests fail instead of truncating.
- **Status (2026-12-19):** `0087` applied. After `e15977c`, `seed_org_01` export returned a ZIP. `seed_doc_000001` and the other synthetic `https://seed.demo` references are withheld as `document_path_missing`. Organization-owned files were included. Cross-organization and unsafe paths still reject the export. Manual acceptance still open.
- **Dependencies:** NHO-40 recommended when docs were public
- **Priority:** P0
- **Acceptance criteria:** Scenario 8 passes; package includes attachments; relationships reconstructible; download auth enforced.
- **Verification:** Scenario 8 + security spot-check on download URLs.
- **Specialist:** backend-specialist + security-auditor

### NHO-48 — Module 18 tasks & communications

- **Description:** Core-usable tasks & communications path (re-enable deferred APIs/UI or scoped substitute). Operator web only. Tenant mobile inbox stays deferred.
- **Status (2026-12-19):** After `e15977c`, Haraka `GET /api/tasks` returned 200 and refreshed overdue-payment reminders. A manual task was created and completed. `reseller3@seed.demo` messages still return 403 `No team functions assigned`, which matches empty team functions for a non-owner `property_manager`. Messaging with the Orbit account-owner operator was not signed in. Tenant mobile inbox remains disabled. The task list API still returns at most 50 rows.
- **Dependencies:** NHO-0
- **Priority:** P0
- **Acceptance criteria:** Operator can complete Core tasks/comms flows required for pilot; not left entirely V1-deferred.
- **Verification:** Manual Core path + tests where APIs change.
- **Specialist:** web-specialist + backend-specialist

### NHO-49 — Maintenance resolve readiness

- **Description:** Maintenance resolve path ready for acceptance (module 07). Existing request-to-resolution only. Unsupported capabilities stay documented gaps.
- **Status (2026-12-19):** A tenant uploaded an organization-scoped maintenance photo. The Haraka operator attached it, the detail page signed it, and the request was resolved. After `e15977c`, bypass tenant `tenant1@seed.demo` reached `/api/mobile/lease` and `/api/mobile/maintenance` with a validated Bearer token. Ordinary tenant `tenant4@seed.demo` stayed on the maintenance 503. Bypass did not enable the deferred tenant inbox. Platform maintenance mode stays enabled.
- **Dependencies:** —
- **Priority:** P1
- **Acceptance criteria:** Scenario 6 request→resolved works on demo data.
- **Verification:** Scenario 6 evidence.
- **Specialist:** web-specialist + qa-reviewer

### NHO-57 — Portfolio and occupant management verification

- **Description:** **Verify** modules 01/02 against existing Implemented/Partial paths (do **not** reclassify working create-tenant/lease/portfolio hierarchy as Missing). Confirm acceptance seed + occupant flows meet Core script with NHO-37 attributes. Corporate occupants/guarantors remain Outside per matrix unless Marc expands.
- **Status (2026-12-19):** Haraka smoke created a mixed-use property and retail unit. Portfolio verification remains the 2026-12-16 record. Manual acceptance still open.
- **Dependencies:** NHO-37
- **Priority:** P1
- **Acceptance criteria:** Verification checklist signed; gaps are only evidenced Partials/Outside items; no unjustified Missing labels.
- **Verification:** qa-reviewer checklist against capability matrix §C.
- **Specialist:** qa-reviewer + web-specialist

### NHO-60 — Retention, deletion, portability (technical)

- **Description:** Verify/adjust **technical** retention, deletion, and portability mechanisms (REQ-IO-03). Not legal compliance. Portability aligns with NHO-47 export; do not build a separate legal-DPA product.
- **Status (2026-12-18):** Landlord `POST /api/profile/delete` now fails closed with HTTP 409 before any organization or finance delete and before auth-user removal. Security and finance approved that safeguard. Tenant grace deletion is unchanged. The permanent plan in `runbooks/phase5-account-deletion-remediation.md` is not approved to implement.
- **Dependencies:** NHO-0; complements NHO-47
- **Priority:** P2 (explicit pilot knowledge mentions retention/deletion; not a ten-scenario blocker alone)
- **Acceptance criteria:** Documented mechanisms; destructive org wipe risks noted; portability path identified (export); gaps logged vs Legal/ops.
- **Verification:** SCI of deletion/export paths + runbook note.
- **Specialist:** backend-specialist + security-auditor

**Phase 5 note — NHO-58 (document categorization / search / versioning / archive / expiry):** Categorization/association remains Partial (REQ-DOC-01) — use existing types; strengthen export relationships in NHO-47. **Version/search/expiry/archive (REQ-DOC-02) stay Outside** per matrix unless Marc elevates. Do not schedule as Missing Core rebuild.

**Phase 5 note — NHO-64 (renewal / termination / templates / reminders):** See coverage assessment. Termination/finance-close → NHO-23; templates/reminders remain Partial reuse/verify — **not** a new full lease-lifecycle product for pilot.

---

## Phase 6 — Owner reporting

| ID | Type | Priority | Depends on | Covers | Specialist |
|---|---|---|---|---|---|
| NHO-54 | ACCEPT + ADJUST | P0 | NHO-33, NHO-24 | scenario 5; module 20; REQ-OWN-* | finance-auditor + web-specialist + backend-specialist | **Deployed `33c87fa` with historical reporting-currency conversion; scenario 5 FX settlement not acceptance-verified** |

### NHO-54 — Owner statement acceptance (strengthened)

- **Description:** Owner statement (module 20) with **expenses**, **applicable fees**, **historical FX**, **reporting currency**, **PDF/CSV outputs**, and **ledger reconciliation**. Property “operational analytics” beyond owner/finance reporting stay distinct from PostHog (NHO-4); do not build a new BI product — verify existing owner/property views only as needed for scenario 5 (see NHO-59 disposition).
- **Dependencies:** NHO-33, NHO-24
- **Priority:** P0
- **Acceptance criteria:** Scenario 5 passes; expenses/fees included where applicable; FX-safe totals; PDF and/or CSV as required; numbers reconcile to ledger (or approved dual-run).
- **Verification:** Scenario 5 + finance-auditor reconcile sign-off.
- **Specialist:** finance-auditor + web-specialist + backend-specialist
- **Status (2026-12-19):** **Deployed as `33c87fa` after plan approval, including historical reporting-currency conversion.** Evidence: `17-PHASE6_EVIDENCE.md`. Audit and approved plan remain in `16-PHASE6_AUDIT.md`. Finance-auditor post-implementation review: PASS WITH NOTES. Security-auditor: PASS WITH NOTES. QA: CONDITIONAL GO. No migration was required. Production smoke confirmed grouped USD/CDF totals, historical conversion, owner scope, print/CSV, tenant dashboard denial, and maintenance gates. Scenario 5 is not fully acceptance-verified because marking the synthetic CDF partial receipt paid returned HTTP 500 and left invoice `INV-2026-000002` unapplied. Phase 4, 4B, and 5 manual acceptance stay open.

---

## Phase 7 — Localization, performance and third-party configuration

| ID | Type | Priority | Depends on | Covers | Specialist |
|---|---|---|---|---|---|
| NHO-44 | ADJUST | P1 | — | REQ-FR-01 | web-specialist |
| NHO-45 | ADJUST + ACCEPT | P0 | — | REQ-WEB-01; Android/3G | web-specialist + qa-reviewer |
| NHO-46 | ADJUST | P2 | demo script includes mobile | tenant bandwidth | mobile-specialist |
| NHO-50 | CONFIG | P0 | NHO-10, NHO-12 | Orbit env pack | ops/vendor + web-specialist |
| NHO-51 | CONFIG + ACCEPT | P2 | NHO-6 approve | PawaPay sandbox only if approved | backend-specialist + qa-reviewer |
| NHO-61 | VERIFY + CONFIG | P2 | NHO-2 | REQ-INF-05 (vendor) | ops/vendor |
| NHO-62 | VERIFY + CONFIG | P2 | NHO-0 | REQ-INF-06; secrets/deploy/rollback | ops/vendor + security-auditor |
| NHO-63 | VERIFY + ACCEPT | P2 | synthetic demo scale | REQ-INF-07 | qa-reviewer + backend-specialist |

### NHO-44 — French Core-surface leaks

- **Description:** Fix French-first Core surface EN leaks (invoices/API/`global-error` class issues per matrix).
- **Dependencies:** —
- **Priority:** P1
- **Acceptance criteria:** Core operator demo surfaces French-complete for scripted paths.
- **Verification:** French UI pass on acceptance routes.
- **Specialist:** web-specialist

### NHO-45 — Android-friendly web + throttled 3G

- **Description:** Android-friendly operator web + throttled 3G evidence.
- **Dependencies:** —
- **Priority:** P0
- **Acceptance criteria:** Evidence pack includes Android Chrome + 3G throttle notes for Core script.
- **Verification:** Device/runtime evidence; qa-reviewer.
- **Specialist:** web-specialist + qa-reviewer

### NHO-46 — Tenant Expo bandwidth (conditional)

- **Description:** Only if mobile tenant is in the demo script. Branded native apps remain Outside.
- **Dependencies:** Demo script decision
- **Priority:** P2
- **Acceptance criteria:** Bandwidth-acceptable tenant flows if in script; else N/A.
- **Verification:** Optional mobile pass.
- **Specialist:** mobile-specialist

### NHO-50 — Orbit env pack

- **Description:** Orbit env pack (Tawk, Resend, brand host, PostHog). No secret commitment in repo.
- **Dependencies:** NHO-10, NHO-12
- **Priority:** P0
- **Acceptance criteria:** Documented env checklist; Orbit demo boots with brand + support + analytics config.
- **Verification:** Config dry-run checklist.
- **Specialist:** ops/vendor + web-specialist

### NHO-51 — PawaPay sandbox (only if approved)

- **Description:** Sandbox only if Marc approves for pilot; live MM remains Outside by default.
- **Dependencies:** NHO-6 + explicit approve
- **Priority:** P2
- **Acceptance criteria:** Sandbox evidence or explicit skip.
- **Verification:** Sandbox ACCEPT or waiver.
- **Specialist:** backend-specialist + qa-reviewer

### NHO-61 — Error / uptime monitoring and incident alerts

- **Description:** **Recommended engineering safeguard** / vendor verification (REQ-INF-05). Confirm PostHog exception capture + vendor uptime/incident alert posture. **Not** a greenfield monitoring product (locked L8).
- **Dependencies:** NHO-2
- **Priority:** P2
- **Acceptance criteria:** Contacts/channels documented; gaps logged; no in-app monitoring rebuild.
- **Verification:** Vendor dashboard + PostHog SCI.
- **Specialist:** ops/vendor

### NHO-62 — Secrets, encryption, deployment and rollback

- **Description:** **Recommended engineering safeguard** / vendor verification (REQ-INF-06). Confirm secrets handling, encryption-at-rest via vendor, Vercel deploy/rollback runbook. Not a new CI platform requirement for pilot start.
- **Dependencies:** NHO-0
- **Priority:** P2
- **Acceptance criteria:** Runbook entries for deploy/rollback and secrets rotation pointers; no secrets in git.
- **Verification:** ops checklist + security-auditor spot-check.
- **Specialist:** ops/vendor + security-auditor

### NHO-63 — Scalability / anticipated volume testing

- **Description:** **Recommended engineering safeguard** (REQ-INF-07). Sanity-test against anticipated pilot customer volume (pool/cron limits already Partially documented). Not a full load-testing program unless Marc expands.
- **Dependencies:** Synthetic demo scale assumptions
- **Priority:** P2
- **Acceptance criteria:** Written volume assumptions + smoke under expected pilot load; blockers logged.
- **Verification:** Limited load/smoke; qa-reviewer note.
- **Specialist:** qa-reviewer + backend-specialist

---

## Phase 8 — Pilot acceptance and Haraka regression

| ID | Type | Priority | Depends on | Covers | Specialist |
|---|---|---|---|---|---|
| NHO-52 | ACCEPT | P0 | explicit prerequisites below | knowledge acceptance | qa-reviewer |
| NHO-53 | ACCEPT | P0 | NHO-11 | Haraka regression | qa-reviewer + web-specialist |

### NHO-52 — Full acceptance script + evidence pack (strengthened)

- **Description:** Run full acceptance script per knowledge file + evidence pack.
- **Dependencies (explicit, non-circular):**
  - Phase 0: NHO-1, NHO-2 (recovery evidence may attach here or under scenario 10)
  - Phase 1: NHO-42; NHO-40 if remediation required
  - Phase 2–3: NHO-20–23, NHO-30–35 (as applicable to scenarios 1–4)
  - Phase 4: NHO-10–13, NHO-43, NHO-12
  - Phase 5: NHO-37–39, NHO-47–49
  - Phase 6: NHO-54
  - Phase 7: NHO-45, NHO-50
  - **Does not depend on NHO-53** (Haraka regression is parallel sibling acceptance, not a prerequisite of Orbit Core script)
  - **Does not depend on itself** or on “Phases 1–5” as an opaque blob
- **Priority:** P0
- **Acceptance criteria:** All ten scenarios evidenced or explicitly waived by Marc; unresolved gaps listed.
- **Verification:** Evidence pack reviewed by qa-reviewer.
- **Specialist:** qa-reviewer

### NHO-53 — Haraka direct-brand regression

- **Description:** Checklist that Orbit white-label did not break Haraka direct-brand.
- **Dependencies:** NHO-11 (brand surfaces landed)
- **Priority:** P0
- **Acceptance criteria:** Haraka login/workspace/email/receipt paths verified; regressions filed or fixed.
- **Verification:** Checklist evidence; parallel to NHO-52 allowed.
- **Specialist:** qa-reviewer + web-specialist

---

## NHO-55–64 coverage assessment

Validated against `01-REQUIREMENTS.md`, `02-CAPABILITY_MATRIX.md`, `03-GAP_ANALYSIS.md`, and `docs/context/white-label-core-pilot.md`. **No new repository audit.**

| ID | Topic | Disposition | Rationale |
|---|---|---|---|
| NHO-55 | API auth, RBAC, webhooks, rate limiting | **Keep as Phase 1 task** (VERIFY + ADJUST) | Auth mostly Implemented; polish evidenced gaps. Rate limiting Outside unless partner API approved |
| NHO-56 | MFA + controlled technical support access | **Outside Core unless Marc opts in** | REQ-SUP-03 Outside; MFA not in acceptance script — recommended safeguard only |
| NHO-57 | Portfolio / occupant verification | **Keep as Phase 5 VERIFY** | Modules 01/02 largely Implemented/Partial — verify, do not rebuild |
| NHO-58 | Doc categorize/search/version/archive/expiry | **Merge / Outside** | DOC-01 Partial → use existing + NHO-47 relationships; DOC-02 Outside |
| NHO-59 | Property dashboards / ops analytics | **Merge into NHO-54 + NHO-4** | Module 20 owner/finance reports are Core; PostHog ≠ PM analytics; no Missing BI product |
| NHO-60 | Retention / deletion / portability | **Keep as Phase 5 P2** | Knowledge mentions technical mechanisms; not legal compliance |
| NHO-61 | Error/uptime/incident monitoring | **Keep as Phase 7 VERIFY** (vendor) | Locked: vendor/config + verification, not greenfield ops |
| NHO-62 | Secrets / encryption / deploy / rollback | **Keep as Phase 7 VERIFY** | REQ-INF-06 Requires verification — safeguard |
| NHO-63 | Scalability / volume testing | **Keep as Phase 7 VERIFY** | Recommended safeguard for pilot volume |
| NHO-64 | Renewal / termination / templates / reminders | **Merge** | Termination/close → NHO-23; templates/reminders Partial reuse; full renewal suite not Missing Core rebuild |

**Explicit pilot requirements** (acceptance / knowledge): security isolation, ledger, FX, CSV import/export, white-label/reseller, module 18, owner statement, Android/3G, recovery, mixed-use seed.

**Recommended engineering safeguards** (not acceptance blockers alone): NHO-56 (if ever opted in), NHO-61, NHO-62, NHO-63, REQ-API-03 rate limiting.

---

## Explicitly outside / reuse (do not schedule as Core rebuild)

| Topic | Disposition |
|---|---|
| Rebuild `support_tickets` | Outside — Tawk (NHO-12) |
| Replace PostHog | Outside |
| Dedicated Supabase prerequisite | Outside |
| In-app backup UI | Outside — NHO-2 vendor |
| Offline capture | **Optional** / Outside unless opted in |
| Branded native apps | Outside (knowledge) |
| Live MM/bank integrations | Outside until approved (NHO-6 assess only) |
| Full commercial CAM/NNN/guarantors | Outside; only minimal mixed-use/retail for seed (NHO-37) |
| Competing ledger | Forbidden |
| Rebuild logos / French report CSV / PawaPay HMAC / lease create uniqueness | Reuse |
| MFA / time-boxed support impersonation (NHO-56) | Outside unless Marc opts in |
| Document version/expiry/archive product (REQ-DOC-02) | Outside |
| Partner public API + rate limiting product | Outside unless NHO-5 expands |
| Full lease renewal product suite (NHO-64) | Not scheduled as NEW Core rebuild; Partial reuse + NHO-23 |

---

## Suggested sequence after NHO-0

1. **Phase 0:** NHO-1–6 (verify/infra)  
2. **Phase 1:** NHO-40, NHO-41, NHO-42, NHO-55 (security)  
3. **Phase 2:** NHO-20→24 (ledger foundation)  
4. **Phase 3:** NHO-30→36 (leases, invoices, FX)  
5. **Phase 4:** NHO-10→15, NHO-43 (white-label/reseller **after** security + finance foundations)  
6. **Phase 5:** NHO-37–39, NHO-47–49, NHO-57, NHO-60  
7. **Phase 6:** NHO-54  
8. **Phase 7:** NHO-44–46, NHO-50–51, NHO-61–63  
9. **Phase 8:** NHO-52 and NHO-53 (parallel siblings)

**Hard dependencies:** FX (NHO-33) and deposits need posting (NHO-20). Issue path (NHO-30) **requires** NHO-20 where posting is required. Reseller isolation (NHO-43) accompanies NHO-13. Attachment export follows storage verify/remediation (NHO-1/40). NHO-52 does not depend on NHO-53.
