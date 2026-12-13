# Nhood Orbit Core — pilot readiness (revised)

**Overall:** Not ready for the acceptance script in `/agent/repos/Hhousing/docs/context/white-label-core-pilot.md`.

**Locked decisions preserved:** same repo; no dedicated-env prerequisite; Haraka + Orbit white-label; Tawk/PostHog reuse; complete existing ledger; no rebuild of working features.

**Knowledge-file corrections:** FX historical path, CSV import, export+attachments, module 18, mixed-use/retail seed, packaging/entitlements, reseller isolation, Android/3G + Haraka regression are **in Core** (not optional). Offline capture and branded native apps remain optional/outside.

**Do not implement** until Marc approves `00-EXECUTIVE_SUMMARY.md` + `04-BACKLOG.md` (including 2026-12-12 sequence correction and NHO-55–64 dispositions).

---

## Acceptance script (from knowledge file) → status

| Acceptance step | Verdict | Status | Notes |
|---|---|---|---|
| Synthetic French demo: 10-unit **mixed-use** + **ground-floor retail** | **Missing / Partial** | Need NHO-37/38 | Use-class was wrongly marked Outside before |
| Create tenant and lease | **Partial pass** | Create Implemented (ops) | Ledger posting still Missing |
| Amend lease | **Fail** | Economic amend Missing | NHO-34 |
| Issue USD invoice before collection | **Fail** | Defective lazy invoice | NHO-30/31 |
| Partial **CDF** receipt vs USD + **immutable FX history** | **Fail** | FX Missing; apply Defective | NHO-33 **required** |
| Arrears | **Fragile** | Partial | NHO-35 |
| Owner statement | **Fragile** | Partial; mix Defective | NHO-54 / NHO-33 |
| Resolve maintenance | **Conditional** | Partial | Module 07; NHO-49 |
| Org **and reseller** isolation | **Unproven** | Org Partial; reseller Missing | NHO-42 + **NHO-43** |
| Export records **and attachments** | **Fail** | CSV Partial; bundle Missing | NHO-47 **required** |
| Close a support ticket | **Config path** | Tawk Implemented; Orbit brand Config | NHO-12 — **not** rebuild tickets |
| Safe recovery | **Verify** | Vendor Config/Verify | NHO-2; non-destructive only |
| Android / 3G | **Unverified** | Partial responsive shell | NHO-45 |
| Direct-brand (Haraka) regression | **Unverified** | — | NHO-53 |

---

## Ten-scenario mapping (stable IDs)

| # | Scenario | Knowledge alignment | Plan IDs |
|---|---|---|---|
| 1 | Create/amend lease | Required | NHO-34 |
| 2 | USD issue-then-collect | Required | NHO-30/31 |
| 3 | Partial CDF + historical FX | **Required** (was wrongly optional) | NHO-33 |
| 4 | Arrears | Required | NHO-35 |
| 5 | Owner statement | Required (module 20) | NHO-54 |
| 6 | Resolve maintenance | Required (module 07) | NHO-49 |
| 7 | Org + **reseller** isolation | Required | NHO-42/43 |
| 8 | Export records + attachments | **Required** | NHO-47 |
| 9 | Support ticket close | Tawk evidence (locked) | NHO-12 |
| 10 | Safe recovery | Vendor non-destructive | NHO-2 |

---

## Module coverage (knowledge Core set)

| Module | In Core? | Pack coverage |
|---|---|---|
| 01 Portfolio | Yes | NHO-37/38 mixed-use/retail seed; **NHO-57** verify (not rebuild) |
| 02 Occupants | Yes | Existing tenant paths; reuse; **NHO-57** verify |
| 03 Leases | Yes | NHO-34 amend; posting NHO-20/21; close/proration NHO-23 |
| 04 Billing/collections | Yes | NHO-30–36 (FX, arrears, allocate) |
| 07 Maintenance | Yes | NHO-49 |
| 10 Documents | Yes | NHO-1/40/47 (DOC-02 version/archive Outside) |
| 18 Tasks/comms | Yes | **NHO-48** (elevated) |
| 20 Analytics/owner reporting | Yes | Owner/finance reports NHO-24/54; **not** PostHog |
| Branded native apps | No | Outside |
| Live MM integrations | Assess only | NHO-6; wire only if approved |

---

## Cross-cutting readiness

| Bar | Ready? |
|---|---|
| Same Hhousing architecture | Yes |
| Dedicated env prerequisite | Not required |
| Brands + reseller-scoped orgs | Missing (org logos only) |
| Historical FX + partial CDF | Missing / Defective apply |
| CSV import + attachment export | Missing / Partial CSV |
| Module 18 tasks/comms | Partial (V1-deferred) — must address |
| Tawk helpdesk | Implemented; Orbit Config required |
| PostHog product analytics | Implemented (≠ module 20) |
| Ledger posting | Missing writers |
| Isolation tests (org + reseller) | Missing |
| Android/3G + Haraka regression | Requires acceptance evidence |

---

## Pack index (canonical local workspace)

| File | Path |
|---|---|
| Knowledge (repo) | `docs/context/white-label-core-pilot.md` |
| Executive | `docs/partenership/nhood-orbit/00-EXECUTIVE_SUMMARY.md` |
| Requirements | `docs/partenership/nhood-orbit/01-REQUIREMENTS.md` |
| Matrix | `docs/partenership/nhood-orbit/02-CAPABILITY_MATRIX.md` |
| Gaps | `docs/partenership/nhood-orbit/03-GAP_ANALYSIS.md` |
| Backlog | `docs/partenership/nhood-orbit/04-BACKLOG.md` |
| Implementation plan | `docs/partenership/nhood-orbit/05-IMPLEMENTATION_PLAN.md` |
| This file | `docs/partenership/nhood-orbit/06-PILOT_READINESS.md` |
| Architectural decisions | `docs/partenership/nhood-orbit/07-ARCHITECTURAL_DECISIONS.md` |

**Sequence reminder:** Phase 0 verify → Phase 1 security → Phase 2 ledger → Phase 3 leases/FX → Phase 4 white-label/reseller → Phase 5 remaining Core → Phase 6 owner reporting → Phase 7 polish/config → Phase 8 acceptance (NHO-52) ∥ Haraka regression (NHO-53).
