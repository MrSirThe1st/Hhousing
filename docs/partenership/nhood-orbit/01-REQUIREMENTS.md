# Nhood Orbit Core — requirements (revised)

**Product under audit:** Hhousing (Haraka Property) — existing operations-first SaaS for DRC. Orbit Core is a **white-label partner** on this codebase; Haraka remains an independent brand.

**Do not implement** until Marc approves `EXECUTIVE_SUMMARY.md` and `BACKLOG.md`.

**Canonical Core scope:** `/agent/repos/Hhousing/docs/context/white-label-core-pilot.md` (linked from `project-context.md`). Modules in Core: **01 portfolio, 02 occupants, 03 leases, 04 billing/collections, 07 maintenance, 10 documents, 18 tasks/comms, 20 analytics/owner reporting**.

This revision incorporates locked product decisions (same repo, no dedicated-env prerequisite, Tawk/PostHog reuse, complete ledger not replace it), re-verified code findings, and reconciliation with the white-label knowledge file.

---

## 1. Pack map

| File | Role |
|---|---|
| `01-REQUIREMENTS.md` (this file) | Catalog + classification legend |
| `02-CAPABILITY_MATRIX.md` | Per-requirement status with code evidence |
| `03-GAP_ANALYSIS.md` | Corrections, defects, architectural options |
| `04-BACKLOG.md` | Prioritized implementation backlog (approval-gated; resequenced 2026-12-12) |
| `05-IMPLEMENTATION_PLAN.md` | Phased plan aligned to backlog |
| `06-PILOT_READINESS.md` | Ten scenarios under revised decisions |
| `00-EXECUTIVE_SUMMARY.md` | Decisions, sequence, approval ask |
| `07-ARCHITECTURAL_DECISIONS.md` | Locked + proposed architecture |

Specialist evidence (historical SCI, not re-run):

- `/cursor/stores/bc-db8d04d2-d2c8-435f-9050-b8440acf7529/internal/nhood-orbit/{backend,finance,security,mobile,qa,web}-findings.md`
- Extra finance notes under `/cursor/stores/bc-db8d04d2-d2c8-435f-9050-b8440acf7529/internal/*-audit.md`

Repo knowledge (required for partner/Core planning):

- `/agent/repos/Hhousing/docs/context/white-label-core-pilot.md`

---

## 2. Classification legend (revised)

| Status | Meaning |
|---|---|
| **Implemented** | Working path meets the Core need; reuse it |
| **Configuration required** | Code/integration exists; env, vendor, brand IDs, or runbook remain |
| **Partially implemented** | Real code exists but does not fully meet the Core need |
| **Missing** | No functional implementation found |
| **Defective** | Path exists but produces incorrect or unsafe results vs Core / finance-controls |
| **Requires verification** | Code suggests a risk or capability; live project / device / vendor dashboard must confirm |
| **Outside the pilot scope** | Explicitly deferred by locked decisions or Core boundary |

### Verification tags

| Tag | Meaning |
|---|---|
| **SCI** | Static code / schema inspection |
| **T-present** | Automated tests on disk (not necessarily executed this pass) |
| **Runtime** | Needs live DB, Storage dashboard, device, or mailbox |
| **Legal/ops** | DPA / consent / controller roles — not engineering |

---

## 3. Locked pilot constraints

1. Work only in `/agent/repos/Hhousing` architecture (Next.js BFF, packages, SQL migrations, org isolation).
2. Haraka Property branding must remain viable; Orbit branding is additive (partner/white-label).
3. Reuse Tawk.to for support; do not restore `support_tickets`.
4. Reuse PostHog for **product usage** analytics; do not conflate with owner/finance reporting.
5. Prefer completing `finance_ledger_*` + posting service over any new books model.
6. No migrations, seeds, production writes, or deploys without explicit approval.
7. Dedicated Supabase project is **not** a prerequisite for starting Core work (environment has no real customers today). Still verify backup/monitoring on current vendors. Use synthetic data; never destructive recovery against production.
8. Historical FX (USD bill / partial CDF receipt with immutable rate history) is **in Core** per knowledge acceptance — not optional.
9. CSV migration and records+attachments export are **in Core**. Offline capture and branded native apps are **outside** unless approved.
10. Helpdesk = reused Tawk.to (Orbit-branded); do not restore in-app `support_tickets`.

---

## 4. Requirement catalog (stable IDs)

### Architecture and APIs

| ID | Requirement |
|---|---|
| REQ-ARCH-01 | Monorepo BFF, shared packages, SQL, org-scoped tenancy |
| REQ-API-01 | Partner-usable API documentation (if integrations are in Core) |
| REQ-API-02 | Auth for operators, tenants, admin, webhooks, jobs |
| REQ-API-03 | Rate limiting (if partner API is in Core) |

### Partner / white-label / platform

| ID | Requirement |
|---|---|
| REQ-RSL-01 | Partner / reseller (or brand) entity distinct from a single Haraka org |
| REQ-RSL-02 | Provision / associate customer orgs to the partner |
| REQ-RSL-03 | Partner-scoped roles (no sibling leakage) |
| REQ-RSL-04 | Plans / module entitlements (or reuse usage billing if accepted) |
| REQ-RSL-05 | Active-unit counting if commercially required |
| REQ-RSL-06 | Suspend / reactivate customer org |
| REQ-RSL-07 | Partner-scoped usage reporting |
| REQ-PLT-01 | Platform administration |
| REQ-WL-01 | Orbit white-label: logos, colours, name, domains/auth, emails, invoices/reports, support widget — **without** removing Haraka |

### Portfolio and occupants

| ID | Requirement |
|---|---|
| REQ-PF-01 | Portfolio hierarchy (building/floor if Core needs it) |
| REQ-PF-02 | Use-class (res/com/mixed/retail) |
| REQ-PF-03 | Unit classification, surface, occupancy |
| REQ-PF-04 | Property ownership associations |
| REQ-PF-05 | Occupancy history |
| REQ-OCC-01 | Individual occupants |
| REQ-OCC-02 | Corporate occupants |
| REQ-OCC-03 | Tenant onboarding / invitations |
| REQ-OCC-04 | Identity documents / guarantors |
| REQ-OCC-05 | Move-in / move-out (ops + finance close) |
| REQ-OCC-06 | Tenant portal (mobile) |

### Documents, tasks, communications

| ID | Requirement |
|---|---|
| REQ-DOC-01 | Store / categorize / associate documents |
| REQ-DOC-02 | Version / search / expiry / archive |
| REQ-DOC-03 | Authorization-gated document access |
| REQ-DOC-04 | Upload optimization |
| REQ-TSK-01 | Tasks |
| REQ-COM-01 | In-app messaging |
| REQ-COM-02 | Notification preferences |
| REQ-COM-03 | Delivery failure / retry |

### Import / export / privacy

| ID | Requirement |
|---|---|
| REQ-IO-01 | Bulk CSV import |
| REQ-IO-02 | Org export including attachments |
| REQ-IO-03 | Deletion / portability mechanisms (not legal compliance) |

### Support and analytics

| ID | Requirement |
|---|---|
| REQ-SUP-01 | Support ticket **product** (open/close in-app) |
| REQ-SUP-02 | Brand-specific support configuration (Tawk/WhatsApp) |
| REQ-SUP-03 | Controlled support access |
| REQ-ANL-01 | Product usage analytics |

### Payments architecture

| ID | Requirement |
|---|---|
| REQ-PAY-01 | DRC Mobile Money aggregator path (PawaPay acceptable) |
| REQ-PAY-02 | Carrier labels / Afrimoney if claimed |
| REQ-PAY-03 | Manager payment method/channel |

### Infrastructure

| ID | Requirement |
|---|---|
| REQ-INF-01 | Isolated staging project as engineering prerequisite |
| REQ-INF-02 | Hosting |
| REQ-INF-03 | Backups (vendor) |
| REQ-INF-04 | Restoration runbook (vendor) |
| REQ-INF-05 | Monitoring / alerts |
| REQ-INF-06 | Deploy / rollback |
| REQ-INF-07 | Scalability limits |
| REQ-INF-08 | Privacy mechanisms (technical) |

### Lease finance

| ID | Requirement |
|---|---|
| REQ-LS-01 | Create lease + move-in proration |
| REQ-LS-02 | Amend lease economics |
| REQ-LS-03 | Lease versioning |
| REQ-LS-04 | Residential vs commercial products |
| REQ-LS-05 | Templates |
| REQ-LS-06 | Deposit liability movements |
| REQ-LS-07 | Rent revisions |
| REQ-LS-08 | Recurring charges |
| REQ-LS-09 | Renewals |
| REQ-LS-10 | Move-out finance close |
| REQ-LS-11 | Reminders |
| REQ-LS-12 | Historical financials (no silent rewrite) |
| REQ-LS-13 | Finance posting service; ledger SoT |

### Multi-currency

| ID | Requirement |
|---|---|
| REQ-FX-01 | USD/CDF labels + org reporting currency |
| REQ-FX-02 | Collect in a different currency than billed |
| REQ-FX-03 | Timestamped rates |
| REQ-FX-04 | Historical rate replay |
| REQ-FX-05 | FX gain/loss |
| REQ-FX-06 | Safe mixed-currency totals |
| REQ-FX-07 | Precision / rounding |

### Billing / collections

| ID | Requirement |
|---|---|
| REQ-COL-01 | Issue recurring invoices before collect |
| REQ-COL-02 | Partial payments |
| REQ-COL-03 | Credits consumed |
| REQ-COL-04 | Allocation |
| REQ-COL-05 | Ops vs ledger balances |
| REQ-COL-06 | Arrears / aging |
| REQ-COL-07 | Corrections / reversals |
| REQ-COL-08 | Receipts |
| REQ-COL-09 | Duplicate prevention |

### Owner reporting

| ID | Requirement |
|---|---|
| REQ-OWN-01 | Owner dashboard |
| REQ-OWN-02 | Owner statement |
| REQ-OWN-03 | Breakdown by owner/property |
| REQ-OWN-04 | Currency-safe reporting |
| REQ-OWN-05 | Date filters |
| REQ-OWN-06 | PDF / CSV |
| REQ-OWN-07 | Ledger-consistent numbers |

### Security

| ID | Requirement |
|---|---|
| REQ-SEC-01 | Organization isolation |
| REQ-SEC-02 | Partner isolation |
| REQ-SEC-03 | RBAC |
| REQ-SEC-04 | Server-side authorization |
| REQ-SEC-05 | Supabase RLS / Data API |
| REQ-SEC-06 | Audit trails |
| REQ-SEC-07 | Cross-org isolation tests |

### Mobile / French / operator web

| ID | Requirement |
|---|---|
| REQ-MOB-01 … REQ-MOB-12 | Tenant Expo/Android (see matrix) |
| REQ-FR-01 | Operator French-complete Core surfaces |
| REQ-FR-02 | Tenant French default |
| REQ-FR-03 | DRC currency/date/timezone |
| REQ-WEB-01 | Android-in-browser operator UX |
| REQ-WEB-02 | Loading / error / retry / duplicate-submit |
| REQ-WEB-03 | Web image compression |

---

## 5. Ten Core acceptance scenarios (pilot gate)

Detail and revised verdicts: `PILOT_READINESS.md`.

| # | Scenario | Core expectation under locked decisions |
|---|---|---|
| 1 | Create / amend lease | Create + **economic** amend (rent/charges) |
| 2 | USD invoice | **Issue** then collect later |
| 3 | Partial CDF vs USD + historical FX | **Required** — originals, currencies, rate, timestamp, balances, reporting currency |
| 4 | Arrears | Overdue / aging usable by collections |
| 5 | Owner statement | Currency-safe owner packet (module 20) |
| 6 | Resolve maintenance | Request → resolved (module 07) |
| 7 | Org **and reseller** isolation | Two orgs + sibling reseller customers; tests |
| 8 | Export records + attachments | **Required** |
| 9 | Support | Orbit **Tawk** ticket open→close evidence (not rebuild tickets) |
| 10 | Safe recovery | Vendor backup + **non-destructive** documented restore |
