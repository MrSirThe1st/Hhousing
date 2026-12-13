# Phase 0 — verification results (NHO-0 … NHO-6)

**Executed:** 2026-12-12 (Africa/Lubumbashi)  
**Workspace:** local `/Users/marcim/Hhousing` (confirmed)  
**Canonical backlog:** `04-BACKLOG.md`  
**Mode:** VERIFY / CONFIG docs only — no application code changes, no migrations, no production config changes, no destructive restore.

**NHO-0:** Approved by Marc (explicit authorization to begin Phase 0).

**Preserved decisions:** existing Supabase project `limhbsmlftgiaqxpoxkf`; shared codebase; Tawk.to; PostHog; PawaPay architecture reuse; no competing ledger; live MM Outside unless separately approved.

Specialists consulted: security-auditor (NHO-1/3 SCI), web-specialist (NHO-4), backend-specialist (NHO-5/6). Parent agent completed live SQL/Storage probes and NHO-2 runbook (qa-reviewer dashboard access unavailable).

---

## Status summary

| ID | Priority | Status | Verdict |
|---|---|---|---|
| NHO-0 | Gate | **Done** | Marc approval granted |
| NHO-1 | P0 | **Done** | `documents` **public**; unauth CDN read confirmed → **NHO-40 required** |
| NHO-2 | P0 | **Partial** | Runbook written; live PITR retention / clone drill / alert contacts **blocked** on dashboard |
| NHO-3 | P0 | **Done** | RLS on; `postgres` **bypasses RLS**; server auth primary; Data API exposed with JWT |
| NHO-4 | P2 | **Done** | PostHog = product usage only; module 20 reports separate |
| NHO-5 | P2 | **Done** | Recommend **internal notes** (not OpenAPI); REQ-API-01 Outside |
| NHO-6 | P2 | **Done** | PawaPay reuse; Orange/Airtel/M-Pesa via aggregator; Afrimoney/bank Outside; live wiring Outside |

---

## NHO-1 — Documents bucket ACL

### Current implementation
- App uploads to Storage bucket `documents` via browser/mobile publishable clients and stores **`getPublicUrl`** results. **Zero** `createSignedUrl` usages.
- No in-repo migration creates the `documents` bucket (dashboard-created). `maintenance-photos` is migration `0045` with `public=true`.
- Document **metadata** APIs are BFF-authorized; object **bytes** are opened via stored public URLs.

### Verification / evidence
- Live SQL `storage.buckets`: `documents.public = true`; `maintenance-photos.public = true`; `listing-media.public = false`.
- Live Storage API (service role): same public flags.
- Live `storage.objects` policies for `documents`: `documents_authenticated_insert`, `documents_authenticated_update` only — **no** authenticated/public SELECT policy on objects (public CDN relies on bucket `public` flag).
- Unauthenticated `HEAD` to `/storage/v1/object/public/documents/<existing-object>` → **200** (image/jpeg).
- Object count: `documents` = 81.

### Confirmed defects / missing
- **REQ-DOC-03 defect:** anyone with a URL can read org documents (public CDN).
- Storage write policies for `documents` are not org-folder scoped (any `authenticated` user can insert/update in bucket) — note for NHO-40 hardening.
- `maintenance-photos` remains public by design today → **NHO-41** decision.

### Unverified / blockers
- None material for NHO-1 acceptance (live ACL obtained). Screenshots optional for evidence pack.

### Implications
- **NHO-40 is P0 and ready** — private bucket + signed/auth download required.
- **NHO-47** export must not emit durable public CDN links without auth.

### Acceptance
**Met.** Verdict: **public** for `documents`; signed/auth download required.

---

## NHO-2 — Vendor backup / PITR + non-destructive drill

### Current implementation
- No in-app backup product (Outside). Infra via vendor (L8).
- Runbook: `runbooks/vendor-backup-restore.md`.

### Verification / evidence
- Project ref + pooler connectivity verified.
- Live `pg_settings`: `wal_level=logical`, `archive_mode=on` (consistent with managed backup infrastructure; **not** a retention proof).
- No Supabase access token / dashboard session in agent environment; no Vercel CLI / `.vercel` link.

### Confirmed gaps
- PITR retention window not recorded.
- Clone restore drill not executed (requires Marc/ops dashboard).
- Vendor monitoring alert contacts not recorded (NHO-61 safeguard).

### Implications
- Scenario 10 acceptance still needs dashboard evidence attach under NHO-52 / this runbook.
- Phase 1 security work is **not** blocked by NHO-2 partials.

### Acceptance
**Partial.** Runbook exists; non-destructive procedure documented; retention + live drill + alert contacts remain open.

---

## NHO-3 — Data API / RLS / privilege posture

### Current implementation
1. **App DB role:** `DATABASE_URL` → `postgres` via transaction pooler; live `rolbypassrls = true` (not superuser).
2. **Implication:** server-side authorization is the **primary** org-isolation control for BFF/`pg` paths; RLS does not constrain the bypassing role.
3. **Supabase clients:**
   - Publishable/anon: auth, Storage uploads, middleware/desktop existence checks on `organization_memberships` / `owner_portal_accesses` / `platform_admins`.
   - Service role: server-only invite/OTP/admin/deletion helpers (not `NEXT_PUBLIC_`).
4. Business CRUD for finance/leases/docs goes through BFF + `pg`, not client Data API.

### Verification / evidence
- Live RLS enabled on sampled core tables (`organizations`, `documents`, `payments`, `leases`, `finance_ledger_entries`, …).
- Typical policies: org-member **SELECT** only (e.g. `members_read_own_org_documents`); writes denied by absence of write policies for JWT roles after `0044`.
- Broad table **grants** to `anon`/`authenticated`/`service_role` (Supabase default); protection for JWT roles is RLS.
- Unauthenticated REST without key → 401 (Data API reachable, not anonymously open).

### Confirmed posture (not invented defects)
- Do **not** claim “RLS alone protects org data.”
- Do **not** claim Data API disabled.
- IDOR/RBAC/webhook defects deferred to NHO-42 / NHO-55 with dedicated tests.

### Implications
- **NHO-42:** prioritize BFF/`pg` two-org IDOR suite.
- **NHO-55:** server auth/RBAC/webhook polish; rate limiting Outside unless NHO-5 expanded (it did not).
- **NHO-40/41:** Storage ACL independent of table RLS.

### Acceptance
**Met.**

---

## NHO-4 — PostHog vs module 20

### Current implementation
- PostHog client (`instrumentation-client.ts`) + server helpers (`posthog-server.ts`) + `/ingest` rewrites — product usage and exceptions.
- Owner/finance reports: `/dashboard/reports`, finance CSV, owner-portal reports — domain payments/expenses/portfolio, **no PostHog imports**.

### Acceptance
**Met.** No plan to replace PostHog or use it as finance SoT (L7 preserved).

---

## NHO-5 — Documented interfaces

### Recommendation
**Internal notes** for CSV import templates (NHO-39) and export package layout (NHO-47).  
**Not** OpenAPI / greenfield partner API unless Marc expands scope.  
REQ-API-01 / REQ-API-03 remain **Outside**.

### Acceptance
**Met.**

---

## NHO-6 — Bank / MM interfaces

### Assess memo
| Interface | Assessment | Pilot |
|---|---|---|
| PawaPay | Architecture present (client, signed deposit webhook, transactions table); env-gated; `PAWAPAY_ENV=sandbox` locally | Reuse; live Outside; sandbox only if NHO-51 approved |
| Orange / Airtel / M-Pesa | Provider codes via PawaPay; SaaS offline display numbers only | No direct carrier APIs; live Outside |
| Afrimoney | Absent | Outside |
| Bank collection | Absent | Outside; optional channel label via NHO-36 |

### Acceptance
**Met.** Live wiring remains Outside.

---

## Phase 1 readiness

| Task | Ready? | Notes |
|---|---|---|
| **NHO-40** | **Yes — P0** | NHO-1 confirmed public CDN |
| **NHO-41** | **Yes — P1** | Needs explicit accept-or-remediate decision for `maintenance-photos` |
| **NHO-42** | **Yes — P0** | NHO-3 posture informs BFF-first IDOR suite |
| **NHO-55** | **Yes — P1** | Depends on NHO-3; rate limiting stays Outside |
| NHO-56 | No (Outside) | Unless Marc opts in |

**Stop:** await Marc approval before starting Phase 1 implementation.
