# Nhood Orbit Core — architectural decisions (planning)

**Status:** Decisions below are either **locked** (product) or **proposed** (need Marc approval before schema/code). Planning only — not implementation authorization.

**Sources:** post-decision revision of the Orbit pack; reconciliation with `docs/context/white-label-core-pilot.md`; gap options A–G.

---

## Part 1 — Locked product decisions (already made)

| # | Decision | Implication |
|---|---|---|
| L1 | Continue in the existing Hhousing repo and architecture | No fork, no separate application |
| L2 | Dedicated Supabase project is **not** a prerequisite | Prior “dedicated env blocker” withdrawn; use current env carefully (no real customers today) |
| L3 | Preserve Haraka Property as an independent brand; enable Nhood Orbit as white-label partner | Partner brand overlay; do not replace Haraka chrome globally |
| L4 | Limit to Core pilot modules **01, 02, 03, 04, 07, 10, 18, 20** | Acceptance still needs mixed-use + ground-floor retail demo attributes |
| L5 | Reuse working features and integrations | Configure/extend; do not rebuild logos, French report CSV, lease create uniqueness, PawaPay architecture |
| L6 | Tawk.to is support | Tickets table dropped in `0058`; do not rebuild in-app helpdesk; Orbit-branded Tawk configuration remains |
| L7 | PostHog stays for product analytics | Distinct from module 20 owner/ops/finance reporting |
| L8 | Infra via existing vendor services | Backup/restore/monitoring/deploy = vendor config + verification, not a greenfield ops product |
| L9 | Preserve and **complete** existing ledger (`finance_ledger_*`) | No competing finance system; finish posting service per `docs/context/finance-controls.md` |
| L10 | Offline capture, branded native apps, live MM/bank integrations | **Outside** Core unless separately approved |

---

## Part 2 — Proposed architecture (need approval)

Letter codes match `03-GAP_ANALYSIS.md` §2.

### A. Brand / partner overlay

**Problem:** Single Haraka-branded Next app; org logos only; no host/brand routing; no reseller tenancy model.

**Proposal (pick before migrations):**

1. **Recommended (knowledge-aligned):** `brands` / `partners` table + host map → brand tokens (name, colours, logos, Tawk IDs, Resend from-name); organizations optionally belong to a partner/reseller.
2. Theme fields on organizations only (faster, weaker reseller story).
3. Host → static brand config in env/code (fastest; limited multi-partner).

**Constraints:**

- Do not remove Haraka paths; Orbit selectable by host or partner association.
- Partner commercial access ≠ unrestricted `platform_admin`.
- Packaging / entitlements are partner controls (Core).

### B. Finance posting

**Problem:** Ledger schema exists (`0035`); runtime source of truth is still `payments`; deposits behave like operational charges; no application writers to `finance_ledger_entries`.

**Proposal:** Central finance posting service in shared packages, used by create-lease charges, recurring generation, mark-paid, void/adjust, move-out deposit in/out. Migrate reporting gradually to ledger-derived views. Keep operational payment statuses as projections where needed.

**Do not:** introduce a second ledger family or abandon `docs/context/finance-controls.md`.

### C. Invoice issuance (defect remediation)

**Problem:** `syncInvoiceForPaidPayment` creates invoices lazily on mark-paid and seeds `total_amount` from the payment amount.

**Proposal:**

1. **Issue** period invoices from lease rent + charge templates (before collection).
2. Mark-paid **allocates** to an existing issued invoice.
3. Keep sync path only after it stops creating wrong totals and enforces currency rules.

### D. Multi-currency / FX

**Problem:** Invoice apply ignores currency equality; no rate book; mixed-currency totals in owner/mobile views.

**Core acceptance requires (knowledge file):** timestamped historical rates; partial CDF receipt against USD invoice; immutable FX history storing originals, currencies, applied rate, timestamp, resulting balances, reporting currency; gain/loss via ledger.

**Same-currency-only is not an acceptable substitute for acceptance.**

### E. Lease economic amend

**Problem:** Lease update API only supports `end_date`, `status`, signing fields.

**Proposal:** Dedicated amend API (preferred) or extended PATCH with effective date; write future charges from new rent; never rewrite past `payments` / ledger events.

### F. Documents storage

**Proposal:** Phase 0 — inspect live Supabase Storage `documents` bucket (`public` flag + policies). If public, switch to private + signed/auth download. `maintenance-photos` is already public by migration `0045` — decide explicitly for Core.

### G. Isolation

**Proposal:** Keep app-layer `organization_id` filters; add two-org IDOR tests; verify Data API exposure on the current project. Reseller isolation tests follow brand/partner model (A).

---

## Part 3 — Executive decision checklist (Marc)

Approve or amend before coding:

1. Brand/partner model: **brands + reseller-scoped orgs** (recommended) vs thinner theme-only.
2. Finance: complete posting service on existing `finance_ledger_*` (locked direction; confirm).
3. Invoices / FX: issue-before-collect + historical FX + partial CDF (required by knowledge file).
4. Lease amend: effective-dated; no history rewrite.
5. Documents: verify ACL; remediate if public; export attachments for acceptance.
6. Support / analytics / infra: Orbit Tawk for ticket lifecycle evidence; PostHog product-usage only; vendor backup runbook (non-destructive).
7. Isolation: org IDOR **and** reseller isolation after partner model lands.
8. Portfolio demo: minimal mixed-use / ground-floor retail attributes (not full CAM) vs fuller commercial model.
9. Module 18: Core-usable tasks/comms path (re-enable deferred or scoped substitute).
10. Confirm Tawk ticket open→close is accepted evidence for “close a support ticket.”
11. Explicit go-ahead for Phase 0 VERIFY / Phase 1 **security** (migrations still need separate approval). White-label/reseller is Phase 4 after security + ledger foundations.
12. Confirm NHO-55–64 dispositions (MFA Outside; DOC-02 Outside; monitoring/deploy/scale as vendor safeguards; renewal merged into closure/Partial reuse).

---

## Part 4 — Corrections applied during planning (do not reintroduce)

| Prior claim | Correction |
|---|---|
| Dedicated Supabase project is a P0 blocker | Withdrawn as prerequisite |
| Rebuild in-app support tickets | Outside; reuse Tawk |
| Need new analytics system | Outside; keep PostHog for product usage |
| Build competing finance/books | Rejected; complete existing ledger |
| Documents are definitely public CDN | Softened: **verify** `documents`; maintenance-photos confirmed public |
| White-label = replace Haraka | Wrong; partner overlay |
| FX optional / same-currency OK for v1 | Withdrawn; historical FX required for acceptance |
| Module 18 optional forever | Elevated into Core |
| CSV import / attachment export optional | Both in Core |
| Mixed-use / retail Outside | In Core for acceptance seed |

---

## Part 5 — Dependency graph (critical path)

Corrected sequence: **verify → security → ledger → invoices/FX → white-label/reseller → remaining Core → owner reporting → polish → acceptance**.

```
Phase 0 verify
  ├─► Storage ACL (F) ──► signed URL remediation (NHO-40) if needed
  └─► RLS / DB privilege / bypass implications (NHO-3)
        └─► Phase 1: org IDOR (NHO-42) + API/RBAC/webhook polish (NHO-55)

Finance posting service (B)          ← Phase 2; before partner overlay
  ├─► Deposit liability
  ├─► Closure snapshots + move-in/out proration (NHO-23)
  ├─► Owner/manager numbers → ledger
  ├─► Expense and other financial write paths (NHO-21)
  └─► FX gain/loss posts

Issue-before-collect (C)             ← Phase 3; **requires** (B) where posting required
  └─► Matched/unmatched allocate ──► FX rates (D)

Lease economic amend (E) ── posts via (B); preserve historical invoices
  └─► Must not rewrite historical payments

Brand/partner model (A)              ← Phase 4 (after security + ledger)
  └─► Orbit Tawk/env config
  └─► Partner provisioning + reseller isolation tests together (NHO-13/43)

Owner statement (module 20)          ← Phase 6; needs FX + ledger balances
Acceptance (NHO-52) ⟂ Haraka regression (NHO-53)   ← parallel siblings; no circular dep
```

---

## Part 4 — Phase 4B locked decisions (2026-12-16)

Approved with Phase 4B implementation plan. Schema apply (`0084`) and app deploy still need separate Marc approval.

| # | Decision | Implication |
|---|---|---|
| 4B-1 | Host→reseller attribution is server-side only | `brand_hosts.reseller_id`, else `brands.primary_reseller_id`, else unique active reseller for brand; ambiguous → invitation required |
| 4B-2 | `customer_registration_mode` ∈ `public` \| `invitation_only` \| `both` | Default `invitation_only`; synthetic Nhood uses `both` for pilot |
| 4B-3 | Standard customer activate is reseller-autonomous | Invite accept creates org/membership/subscription without platform_admin; platform fulfill retained for exceptional `provisioning_requests` |
| 4B-4 | Invitation tokens follow team-invite pattern | SHA-256 `token_hash`, ~7-day expiry, single-use, brand host must match |
| 4B-5 | Registration ≠ subscription ≠ payment | Account registration (auth) ≠ workspace provisioning (org+membership) ≠ commercial package grant (`organization_subscriptions`, modules only) ≠ payment settlement (outside this table). Public grants **default** package only; invite grants reseller-selected **active** package. `status=active` means modules entitled, not money collected. |
| 4B-6 | Nhood dual activity | `org_kind=reseller_operating` for partner PM workspace; reseller_admin does **not** auto-join customer orgs; dual-hat uses `hh_workspace_mode` switcher |
| 4B-7 | Existing Haraka orgs untouched | Stay `brand_haraka` / `reseller_id` null; never auto-transfer to Orbit |

Evidence: `13-PHASE4B_EVIDENCE.md`. Phase 5 not started.
