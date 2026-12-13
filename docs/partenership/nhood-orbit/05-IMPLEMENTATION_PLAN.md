# Nhood Orbit Core — implementation plan (approval-gated)

**Status:** Planning only. **Do not implement** until Marc approves this plan with `00-EXECUTIVE_SUMMARY.md`, `07-ARCHITECTURAL_DECISIONS.md`, and `04-BACKLOG.md`.

**Canonical scope:** `docs/context/white-label-core-pilot.md` (Core modules **01, 02, 03, 04, 07, 10, 18, 20**).

**Working backlog IDs:** `NHO-*` in `04-BACKLOG.md`. Repo link `white-label-core-backlog.md` is still missing; this pack is the working plan until that file exists.

**Revision (2026-12-12):** Sequence corrected — security and ledger foundations before white-label; task strengthenings and NHO-55–64 dispositions mirrored from `04-BACKLOG.md`.

---

## Locked constraints (must not be violated)

- Stay in the existing Hhousing monorepo and architecture (no fork / separate app).
- No dedicated Supabase project as a **prerequisite**; use the current environment carefully with synthetic data and safe migrations.
- Preserve Haraka as an independent brand; enable Nhood Orbit as a white-label partner overlay.
- Reuse Tawk.to (support), PostHog (product analytics), existing logo upload, French reports CSV, PawaPay architecture — configure or extend, do not rebuild.
- **Complete** the existing `finance_ledger_*` posting path; do not introduce a competing ledger.
- Never run destructive recovery against production.
- Outside unless separately approved: branded native apps, offline capture, live MM/bank integrations, in-app ticket rebuild, PostHog replacement, in-app backup UI, MFA/support-impersonation product, document version/archive product, partner public API rate-limiting product.

---

## Gate

| Step | Action |
|---|---|
| 0 | **Marc approval (NHO-0)** of architectural decisions, Tawk-as-ticket evidence, minimal mixed-use/retail model, the resequenced `NHO-*` backlog, and NHO-55–64 dispositions |
| 0b | Separate explicit approval before any schema migration, seed/wipe, production write, or deploy |

---

## Phased sequence (corrected)

### Phase 0 — Approval and infrastructure verification

| Focus | Backlog | Outcome |
|---|---|---|
| `documents` Storage ACL | NHO-1 | Confirm public flag / policies before remediation |
| Vendor backup / PITR + non-destructive drill | NHO-2 | Recovery evidence without destroying prod |
| Data API / RLS / DB privilege + RLS-bypass implications | NHO-3 | Security posture; informs Phase 1 |
| PostHog vs module 20 reporting boundary | NHO-4 | Product usage ≠ owner/finance reports |
| Documented interfaces / CSV needs | NHO-5 | Assess only |
| Bank/MM interfaces | NHO-6 | Assess only; no live wiring unless approved |

### Phase 1 — Security and authorization

| Focus | Backlog | Outcome |
|---|---|---|
| Private documents + signed/auth download (if needed) | NHO-40 | Depends on NHO-1 |
| Maintenance-photos public policy decision | NHO-41 | Explicit accept or remediate |
| Two-org IDOR tests (+ fixes) | NHO-42 | Scenario 7 org |
| API auth / RBAC / webhook polish; rate limiting Outside unless API expanded | NHO-55 | Evidenced gaps only |
| MFA / controlled support access | NHO-56 | **Outside** unless Marc opts in |

### Phase 2 — Financial ledger foundation

| Focus | Backlog | Outcome |
|---|---|---|
| Finance posting service (transactional, idempotent, reconcile tests) | NHO-20 | Canonical books writer |
| Wire create / recurring / mark-paid / expenses / applicable writes | NHO-21 | Runtime posts through service |
| Deposit liability in/out | NHO-22 | Deposits are liabilities |
| Closure snapshots + move-in/move-out proration | NHO-23 | Closure rules + shared proration |
| Owner/manager balances from ledger | NHO-24 | Module 20 path |

### Phase 3 — Leases, invoices and FX

| Focus | Backlog | Outcome |
|---|---|---|
| Issue-before-collect USD invoice (**mandatory** ledger dependency) | NHO-30 | Scenario 2 |
| Matched/unmatched receipts, partial allocate, duplicate prevention | NHO-31 | Defect remediation |
| Corrections / reversals / void-credit consistency | NHO-32 | AR integrity |
| Historical FX (manual rates, settlement, differences, precision, presentation) | NHO-33 | Scenario 3 (required) |
| Effective-dated amend + recurring amendments; preserve history | NHO-34 | Scenario 1 |
| Arrears aging + processing independent of page visits | NHO-35 | Scenario 4 |
| Payment method/channel (if needed) | NHO-36 | Receipt evidence |

### Phase 4 — White-label and reseller architecture

| Focus | Backlog | Outcome |
|---|---|---|
| Configurable brands + reseller-scoped orgs | NHO-10 | Haraka direct-brand preserved |
| Brand on login/workspace, invites/recovery, email, receipts | NHO-11 | Reuse org logo upload |
| Orbit Tawk property/widget + ticket open→close evidence | NHO-12 | Support without rebuilding tickets |
| Partner provisioning; partner admin ≠ platform_admin | NHO-13 | Scoped suspend |
| Packaging / entitlements | NHO-14 | Partner commercial controls |
| Partner usage reporting | NHO-15 | Commercial account visibility |
| Reseller isolation tests **with** reseller implementation | NHO-43 | Scenario 7 reseller |

### Phase 5 — Remaining Core functionality

| Focus | Backlog | Outcome |
|---|---|---|
| Mixed-use / ground-floor retail attributes | NHO-37 | Acceptance seed model |
| French 10-unit synthetic demo seed | NHO-38 | Non-destructive |
| CSV migration (opening balances, validation, duplicates, errors) | NHO-39 | Knowledge requirement |
| Export records + attachments (secure download, relationships) | NHO-47 | Scenario 8 |
| Module 18 tasks & communications Core path | NHO-48 | Not left deferred forever |
| Maintenance resolve readiness | NHO-49 | Scenario 6 |
| Portfolio / occupant verification (no false Missing) | NHO-57 | Modules 01/02 |
| Retention / deletion / portability (technical) | NHO-60 | REQ-IO-03 |
| Doc version/archive product | NHO-58 | **Outside** (merge note) |
| Full renewal suite | NHO-64 | **Merged** into NHO-23 + Partial reuse |

### Phase 6 — Owner reporting

| Focus | Backlog | Outcome |
|---|---|---|
| Owner statement: expenses, fees, FX, reporting currency, PDF/CSV, ledger reconcile | NHO-54 | Scenario 5 / module 20 |
| Property dashboards / ops analytics beyond owner reports | NHO-59 | **Merged** into NHO-54 + NHO-4 |

### Phase 7 — Localization, performance and third-party configuration

| Focus | Backlog | Outcome |
|---|---|---|
| French Core-surface leaks | NHO-44 | French-first |
| Android-friendly web + throttled 3G evidence | NHO-45 | Knowledge acceptance |
| Tenant Expo bandwidth (only if in demo script) | NHO-46 | Conditional |
| Orbit env pack (Tawk, Resend, brand host, PostHog) | NHO-50 | Config |
| PawaPay sandbox only if approved | NHO-51 | Outside by default |
| Vendor monitoring / incident alerts | NHO-61 | Safeguard VERIFY |
| Secrets / encryption / deploy / rollback | NHO-62 | Safeguard VERIFY |
| Pilot volume scalability smoke | NHO-63 | Safeguard VERIFY |

### Phase 8 — Pilot acceptance and Haraka regression

| Focus | Backlog | Outcome |
|---|---|---|
| Full acceptance script + evidence pack | NHO-52 | Explicit non-circular prerequisites |
| Haraka direct-brand regression | NHO-53 | Parallel sibling to NHO-52 |

---

## Suggested parallelization after NHO-0

1. Phase 0 verifies (NHO-1–6) first; NHO-3 informs Phase 1.
2. Phase 1 security (NHO-40/41/42/55) before exposing new partner surfaces.
3. Phase 2 ledger (NHO-20–24) then Phase 3 invoices/FX (NHO-30–36).
4. Phase 4 white-label/reseller (NHO-10–15, NHO-43) **after** security + finance foundations.
5. Phase 5 remaining Core → Phase 6 owner reporting → Phase 7 polish/config → Phase 8 acceptance.

**Hard dependencies:** FX (NHO-33) and deposit liability need posting (NHO-20). NHO-30 **requires** NHO-20 where posting is required. Reseller isolation (NHO-43) accompanies NHO-13. Attachment export should follow storage verify (NHO-1/40). NHO-52 does **not** depend on NHO-53.

---

## Knowledge-file items elevated into this plan (must not be deferred)

1. Historical FX + partial CDF receipt + reporting currency
2. CSV migration **and** records + attachments export
3. Module **18** tasks and communications Core subset
4. Mixed-use / ground-floor retail attributes for the 10-unit seed
5. Partner packaging/entitlements + reseller isolation
6. Branded invitations/recovery; Haraka direct-brand regression
7. Android / 3G acceptance evidence on operator web

---

## Local pack placement

Canonical working copy in this repo:

```
docs/partenership/nhood-orbit/
  00-EXECUTIVE_SUMMARY.md
  01-REQUIREMENTS.md
  02-CAPABILITY_MATRIX.md
  03-GAP_ANALYSIS.md
  04-BACKLOG.md
  05-IMPLEMENTATION_PLAN.md   ← this file
  06-PILOT_READINESS.md
  07-ARCHITECTURAL_DECISIONS.md
  README.md
```

Suggested alternate spelling path if normalizing later: `docs/partnerships/nhood-orbit/` (do not fork content — single canonical set).

Keep `docs/context/white-label-core-pilot.md` as the canonical public-safe engineering brief already in the repo.
