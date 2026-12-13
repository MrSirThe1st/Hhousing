# Nhood Orbit Core — gap analysis (revised)

Planning document. **No implementation.** Classifications: `REQUIREMENTS.md` §2.

**Canonical Core scope source:** `/agent/repos/Hhousing/docs/context/white-label-core-pilot.md` (registered in `project-context.md`). Linked sibling `white-label-core-backlog.md` is **not in the repo yet** — this pack’s `BACKLOG.md` is the working plan until that file exists.

---

## 0. Reconciliation with `white-label-core-pilot.md` (delta only)

### Overlooked or under-weighted before the knowledge file

| Knowledge requirement | Prior pack treatment | Correction |
|---|---|---|
| Core modules **01 portfolio, 02 occupants, 03 leases, 04 billing, 07 maintenance, 10 documents, 18 tasks/comms, 20 analytics/owner reporting** | Module 18 (tasks/comms) treated as optional V1-deferred polish | **In Core.** Re-enable or deliver a Core subset of tasks/comms; don’t leave entirely deferred without Marc exception |
| Acceptance: **10-unit mixed-use building with ground-floor retail** | Use-class / building marked Outside | **In Core for demo data.** Need property/unit attributes sufficient for mixed-use + ground-floor retail (minimal model, not full commercial CAM) |
| **USD invoice + partial CDF receipt + immutable historical FX** (rate, timestamp, balances, reporting currency) | FX left as Marc keep/drop (v1a vs v1b) | **FX is Core acceptance.** Promote full historical FX path; same-currency-only is **not** sufficient |
| **CSV migration** + structured records **and attachments** export | Import Outside; export “confirm with Marc” | **Both in Core** |
| Partner controls **packaging & entitlements** | Entitlements soft/P2 | **In Core** (partner packaging/entitlements), distinct from platform_admin |
| White-label **invitations / recovery** | Covered loosely under emails | Explicit: branded invite + password recovery surfaces |
| **Reseller isolation** + org isolation | Org IDOR P0; partner isolation P1 | Both required for acceptance |
| **Direct-brand (Haraka) regression** | Implied | Explicit acceptance: Orbit brand must not break Haraka |
| **Android / throttled 3G** verification | Partial / optional | Required acceptance evidence (responsive web; branded native apps still separately scoped) |
| Offline capture | Missing gap | Knowledge: **optional** → Outside unless Marc opts in |
| Assess bank/MM interfaces; integrations separately scoped | Aligned | Keep **assess** in plan; live Orange/Airtel/M-Pesa/Afrimoney/PawaPay wiring **Outside** unless approved |
| “Close a support ticket” in acceptance | Tawk config path | Keep locked decision: **reuse Tawk** (ticket forwarding). Acceptance evidence = Orbit-branded Tawk ticket open→close, **not** restoring `support_tickets` |
| Safe recovery | Vendor verify | Keep; knowledge forbids **destructive** recovery against production — synthetic data + documented non-destructive drill |
| Documented interfaces | Soft Outside | Add **assess** documented interfaces for Core; full OpenAPI only if needed for migration/partner ops |

### Conflicts resolved (knowledge vs locked decisions)

| Topic | Resolution |
|---|---|
| Dedicated env | Unchanged: **not** a prerequisite; use existing infra carefully |
| Tawk vs “support ticket” wording | Tawk is the helpdesk; do not rebuild tickets |
| PostHog vs “analytics” module 20 | Module 20 = **owner/ops reporting**; PostHog = product usage only |
| Ledger | Unchanged: complete existing ledger; FX posts through it |
| Branded native apps | **Outside** Core (knowledge); web white-label in |
| FX optional | **Withdrawn** — knowledge acceptance requires historical FX |

### Architecture note reinforced by knowledge file

Proposed direction matches decision A: **configurable brands + reseller-scoped organizations** in the same codebase; validate architecture before implementation. Partner commercial access ≠ unrestricted `platform_admin`.

---

## 1. Corrections to the previous audit

| Prior claim | Correction |
|---|---|
| Dedicated Supabase project is a P0 blocker | **Withdrawn as prerequisite.** Existing production has no real customers. Backup/restore/monitoring → vendor **Configuration required** / **Requires verification** |
| Rebuild in-app support tickets for scenario 9 | **Outside the pilot scope.** Tickets dropped in `0058_drop_support_tickets.sql`. **Reuse Tawk.to**; configure Orbit-branded property/widget |
| Need analytics system for Orbit | **Outside the pilot scope.** PostHog already integrated. Keep product-usage analytics distinct from owner/finance reporting |
| Build competing finance/books | **Rejected.** Preserve and **complete** `finance_ledger_*` + posting service per `docs/context/finance-controls.md` |
| Documents are public CDN | Softened to **Requires verification** for `documents` bucket (no in-repo bucket migration). **Confirmed public** for `maintenance-photos` (`0045`, `public=true` + public SELECT). Code **does** call `getPublicUrl` widely |
| White-label = replace Haraka | Wrong. Haraka stays independent; Orbit is a **partner brand overlay** |
| Rebuild org logos / French reports / PawaPay architecture | **Do not rebuild** — extend or configure |

---

## 2. Architectural decisions proposed for approval

### A. Brand / partner overlay (REQ-WL-01, REQ-RSL-*)

**Problem:** One Haraka-branded Next app; org logos only; no host/brand routing.

**Proposal (pick one before schema):**

1. **`brands` / `partners` table** + host map → brand tokens (name, colours, logos, Tawk IDs, Resend from-name) applied in layout/email/invoice; orgs optionally belong to a partner.
2. **Theme fields on organizations** only (faster, weaker reseller story).
3. **Host → static brand config** in env/code (fastest config; limited multi-partner).

**Constraint:** Do not remove Haraka paths; Orbit must be selectable by host or partner association.

### B. Finance posting (REQ-LS-13, REQ-LS-06, REQ-COL-*)

**Problem:** Schema + triggers exist (`0035`); runtime SoT is `payments`; deposits are charge-like; no posting service.

**Proposal:** Implement `packages/` finance posting service used by create-lease charges, recurring generation, mark-paid, void/adjust, move-out deposit in/out. Migrate reporting gradually to ledger-derived views. Keep operational payment statuses as projections where needed.

**Do not:** introduce a second ledger table family or abandon `finance-controls.md`.

### C. Invoice issuance (REQ-COL-01) — defect remediation

**Problem:** `syncInvoiceForPaidPayment` creates invoices on mark-paid and seeds `total_amount` from the payment amount (`postgres-invoice.repository.ts`).

**Proposal:**

1. **Issue** period invoices from lease rent + charge templates (new path / cron or operator action).
2. Mark-paid **allocates** to existing issued invoice.
3. Keep sync path for backward compatibility only after it stops creating wrong totals and enforces currency rules.

### D. Multi-currency (REQ-FX-*)

**Problem:** Apply ignores currency; no rate book; owner/mobile mix totals.

**Knowledge file requires Core v1b-class behavior:** timestamped historical rates; partial CDF receipt against USD invoice; immutable FX history (originals, currencies, rate, timestamp, balances, reporting currency); gain/loss via ledger. Same-currency-only is **not** an acceptable substitute for acceptance.

### E. Lease economic amend (REQ-LS-02 / REQ-LS-07)

**Problem:** `UpdateLeaseRecordInput` / `updateLease` only `end_date`, `status`, signing.

**Proposal:** Dedicated amend API (preferred) or extended PATCH with effective date; write future charges from new rent; never rewrite past `payments` / ledger events.

### F. Documents (REQ-DOC-03)

**Proposal:** Phase 0 — inspect current Supabase Storage `documents` bucket (`public` flag + policies). If public, switch to private + `createSignedUrl` (or authenticated download API). Leave maintenance-photos policy decision explicit (today public by migration).

### G. Isolation (REQ-SEC-01/07)

**Proposal:** Keep app-layer org filters; add two-org IDOR tests; verify Data API exposure on current project. Partner isolation follows brand/partner model (A).

---

## 3. Defects (confirmed in source)

| Defect | Path | Why it matters |
|---|---|---|
| Lazy invoice + total = payment amount | `packages/data-access/src/invoices/postgres-invoice.repository.ts` `syncInvoiceForPaidPayment` | Scenario 2; multi-charge period documents wrong |
| No currency check on apply | same | Cross-currency false settlement |
| Deposit as operational payment | create lease / reporting / move-out metadata | Violates finance-controls deposit rule |
| Owner/mobile mixed-currency totals | `owner-portfolio-view.ts`, mobile payments due total | False owner packets |
| Invoice void credits without unwinding payments | `voidInvoice` | Double vision AR |
| Maintenance photos public | `0045_storage_maintenance_photos_bucket.sql` | Anyone with URL can read |

---

## 4. Gaps still Missing / Partially implemented (Core-relevant)

| Area | Gap | Work type |
|---|---|---|
| Partner white-label | Brand entity, colours, name, domain/auth, Orbit Tawk | New development + configuration |
| Ledger posting | No writers | New development (complete architecture) |
| Issue-before-collect | No issue API | New development + defect remediation |
| FX (if in Core) | No rates | New development |
| Rent amend | Narrow PATCH | Feature adjustment |
| Isolation tests | No IDOR suite | Acceptance testing + possible fixes |
| Payment method field | Absent | Feature adjustment (if Core needs) |
| Web image compress | Absent | Feature adjustment |
| French EN leaks | Known list | Feature adjustment |

---

## 5. Explicitly outside pilot (do not backlog as Core build)

- In-app ticket system (reverting `0058`)
- PostHog replacement / finance “analytics” product
- Dedicated staging Supabase as a start gate
- In-app backup/restore UI
- Full commercial CAM/NNN/guarantors (minimal mixed-use/retail seed **is** in Core)
- Live Afrimoney / carrier / PawaPay production wiring (assess only unless approved)
- Offline capture; branded native apps
- Full OpenAPI unless documented interfaces assessment (NHO-5) requires it
- Replacing org logo upload, French report CSV, lease create, recurring uniqueness

---

## 6. Dependency graph (critical path)

Corrected (2026-12-12): security + ledger before white-label. Detail in `04-BACKLOG.md` / `05-IMPLEMENTATION_PLAN.md`.

```
Phase 0 verify (F storage, RLS/privileges)
  └─► Phase 1 security: signed docs if needed; org IDOR; API/RBAC/webhook polish

Finance posting service (B)          ← Phase 2
  ├─► Deposit liability correct (REQ-LS-06)
  ├─► Closure snapshots + move-in/out proration
  ├─► Owner/manager numbers → ledger (REQ-OWN-07)
  ├─► Expense and other financial write paths
  └─► FX gain/loss posts (Core acceptance)

Issue-before-collect (C)             ← Phase 3; requires (B) where posting required
  └─► Matched/unmatched allocate ──► FX rates (D)

Lease economic amend (E) ── post via (B); preserve historical invoices
  └─► Must not rewrite historical payments

Brand/partner model (A)              ← Phase 4
  └─► Orbit Tawk/env config
  └─► Partner provisioning + reseller isolation together

Owner statement ── needs FX + ledger balances (Phase 6)
Acceptance (NHO-52) ⟂ Haraka regression (NHO-53)
```

---

## 7. Residual Requires verification

- ~~Live `documents` bucket public flag and Storage RLS~~ → **Verified public** (Phase 0 NHO-1); remediate NHO-40
- Supabase PITR / backup **retention window** + clone restore evidence; Vercel rollback (runbook drafted; dashboard open — NHO-2 Partial)
- ~~Data API exposure + applied RLS on current project~~ → **Verified** (Phase 0 NHO-3): RLS on; `postgres` bypasses RLS; server auth primary
- Whether `finance_ledger_entries` has any historical rows
- Android Chrome operator shell; mailbox delivery for branded email
- PawaPay sandbox end-to-end (when flags enabled; Outside unless NHO-51 approved)
