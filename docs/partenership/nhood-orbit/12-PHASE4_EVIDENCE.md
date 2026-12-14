# Phase 4 — White-label / reseller evidence

**Workspace:** `/Users/marcim/Hhousing`  
**Date:** 2026-12-14 (Africa/Lubumbashi)  
**Constraints:** NHO-2 **Partial**; WhatsApp deferred; branded native apps Outside; **Phase 5 not started.**

Status vocabulary (use these only):

| Layer | Meaning |
|---|---|
| **Implemented** | Code + prepared migrations landed in repo |
| **Deployed** | Production schema and/or app revision live |
| **Acceptance-verified** | Scenario / ops evidence captured |

**Phase 4 is not declared complete.** NHO-12 remains Partial (Orbit Tawk IDs + scenario 9). Scenario 7 has automated coverage; live multi-reseller manual evidence still pending where synthetic admin/domain config is incomplete.

---

## Status summary

| ID | Implemented | Deployed | Acceptance-verified | Notes |
|---|---|---|---|---|
| NHO-10 | Yes | Schema **yes** (0080); app **pending push** | Partial | Brands/hosts/session/org cookie; strict allowlist |
| NHO-11 | Yes | App **pending push** | Partial | Auth chrome, emails, invites, print/invoice, legal/support |
| NHO-12 | Yes (code) | Partial | **No** | Tawk brand-aware; Orbit Tawk IDs null; scenario 9 **not** claimed |
| NHO-13 | Yes | Schema seed yes; app **pending push** | Partial | `/reseller` + APIs; platform fulfill; no reseller_admins rows yet |
| NHO-14 | Yes | Schema package seed yes; app **pending push** | Partial | Core API path entitlement gates; Haraka SaaS ungated by Core modules |
| NHO-15 | Yes | App **pending push** | Partial | Reseller commercial usage (no ledger) |
| NHO-43 | Yes (automated) | App **pending push** | Partial | Hub tests green; live scenario 7 isolation evidence incomplete |

---

## Pre-apply operational readiness (GO)

Independent security + QA: **conditional GO** for migrate → deploy (not Phase 4 “complete”). Follow-ups already landed: subscription fail-closed; `reseller_admins` SELECT-own; fulfill `FOR UPDATE`; unknown-host ≠ Haraka chrome; Core API entitlement deny.

| Check | Result |
|---|---|
| Entitlement coverage | Core operator API prefixes gated via `rejectIfApiPathModuleNotEntitled` / permission→module map; nav soft-hide; SaaS `/api/billing/*` not Core-gated |
| Documents Storage RLS | `0081` INSERT/UPDATE/DELETE require `user_org_ids()` (or `users/{uid}/`); bucket `documents` **private**; **no** authenticated SELECT policy on documents (reads via BFF + service role) |
| Migration compatibility | Additive 0080 tables/columns; org backfill `brand_id=brand_haraka`, `reseller_id null`; 0081 replaces 0067 write policies |
| Rollback | App = prior Vercel deployment; schema additive (drop policies/tables only with explicit plan); NHO-2 PITR Partial |
| Haraka preservation (pre/post migrate) | 15 orgs Haraka-direct; 43 memberships; 1157 `finance_ledger_entries`; 16 SaaS invoices; 0 reseller-org invoices |
| Host allowlist | Prod: `www.harakaproperty.com` (primary), `harakaproperty.com`; apex → www 307; auth callback path live |
| Automated verify | Focused Phase 4 suites + typecheck + production build (prior run) green |

---

## Migrations applied (production)

Applied via `apps/web-manager/scripts/apply-phase4-brand-migrations.mjs` (Marc-authorized). Numbered files are **not** mirrored as `0080`/`0081` rows in `supabase_migrations.schema_migrations` (dashboard uses timestamp versions); track here.

| Migration | Result |
|---|---|
| `0080_brands_resellers_packages.sql` | **Applied** — brands, hosts, resellers, packages, entitlements, subscriptions, provisioning; org backfill |
| `0081_documents_storage_org_scoped_writes.sql` | **Applied** — documents Storage writes membership-scoped |

### Post-migrate integrity probes (2026-12-14)

| Probe | Result |
|---|---|
| Brand tables present | brands, brand_hosts, resellers, reseller_admins, commercial_packages, package_entitlements, organization_subscriptions, provisioning_requests |
| `brand_hosts` | Haraka www/apex + localhost/127.0.0.1; Orbit synth `orbit.localhost`, `orbit-synthetic.vercel.app` |
| Brands | `brand_haraka` (Tawk set); `brand_orbit_synthetic` (Tawk **null**) |
| Orgs | 15 Haraka-direct (`reseller_id` null); 0 non-Haraka brand; 0 null brand |
| Memberships | 43 |
| Ledger | 1157 `finance_ledger_entries` |
| SaaS invoices | 16; reseller-org invoices **0** |
| Package seed | `pkg_nhood_core_pilot` / 8 module entitlements / reseller `reseller_nhood_synthetic` |
| `reseller_admins` | **0 rows** (grant via platform admin API when ops ready) |
| Documents policies | insert/update/delete `*_org_membership`; no documents SELECT for authenticated |

---

## Host allowlist / auth callbacks

- Strict resolution: unknown host → `host_not_allowed` (neutral chrome; session brand filter matches no org).
- Legitimate Haraka production hosts seeded; apex redirects to www (verified HTTP 307 → `https://www.harakaproperty.com/login`).
- Auth callbacks use `window.location.origin/auth/callback` — require Supabase Auth redirect allowlist for each production/preview hostname added to `brand_hosts`.
- Preview/dev hosts must be inserted into `brand_hosts` explicitly (no silent Haraka fallback).

---

## Scenario 7 — Reseller isolation

| Case | Automated | Live evidence |
|---|---|---|
| Org A≠B IDOR (NHO-42) | Yes | Smoke after app deploy |
| Cross-reseller customers invisible | Yes (R1/R2/R7) | Pending (need second reseller + admins) |
| Reseller ≠ platform_admin | Yes (R9) | Pending |
| Brand spoof / forged org cookie | Yes | Pending |
| Package cross-reseller deny | Yes (R6) | Pending |
| Entitlement bypass deny | Yes | Pending |
| Provisioning fulfill platform-only | Yes (R5) | Pending |

**Capture when config permits:** grant synthetic reseller admin; hit `/reseller` on Orbit synth host; attempt cross-brand org cookie + cross-reseller customer IDs; record deny evidence here.

---

## Scenario 9 — Tawk open → close

**Not acceptance-verified.** Do not claim branded support acceptance.

| Step | Expected | Evidence |
|---|---|---|
| 9.1 Orbit host with Tawk IDs | Widget loads Orbit IDs | Blocked: `tawk_*` null on `brand_orbit_synthetic` |
| 9.2 Open chat | Panel opens | Pending |
| 9.3 Close chat | Panel closes | Pending |
| 9.4 Haraka regression | Haraka Tawk still loads | Pending post-deploy |
| 9.5 Orbit before IDs set | No Haraka leakage; mailto works | Code-ready |

---

## External configuration Marc must provide

### Tawk.to (NHO-12 / scenario 9)
1. Create Orbit Tawk property + widget (separate from Haraka).
2. Set `brands.tawk_property_id` / `brands.tawk_widget_id` for `brand_orbit_synthetic` (or real Orbit brand when approved).
3. Confirm Orbit support email (`brands.support_email`) for mailto fallback.
4. Non-Haraka brands **must not** fall back to Haraka Tawk env defaults.

### Resend
1. Keep `RESEND_API_KEY` + `RESEND_FROM_EMAIL` in Vercel (Haraka default From).
2. For Orbit-branded From address: verify domain in Resend; set `brands.resend_from_email` (+ optional `resend_from_name`). Until set, display name brands From name but address stays `RESEND_FROM_EMAIL`.
3. Add any Orbit reply-to / support mailboxes ops wants in brand row.

### Custom domains / Auth
1. Vercel: attach Orbit (or synthetic preview) domain to web-manager project.
2. DNS: CNAME/A as Vercel requires.
3. Insert hostname into `brand_hosts` (`environment` production|preview|development).
4. Supabase Auth: add `https://{host}/auth/callback` (and site URL if needed) to redirect allowlist.
5. Real Orbit assets/domains replace synthetic only after partner approval — keep synthetic until then.

### Reseller ops
1. `POST /api/admin/reseller-admins` (platform_admin) to grant synthetic admin user.
2. Optional: map preview URL `orbit-synthetic.vercel.app` in Vercel if using that seeded host.

---

## Post-deploy verification checklist

Update results after app deploy commit lands on Vercel production:

1. Haraka direct registration/login on `www.harakaproperty.com`
2. Synthetic reseller branding on allowlisted Orbit host (or document blocked until DNS)
3. Reseller admin UI + provisioning request create
4. Platform fulfill → org brand/reseller/subscription
5. Org switcher + cross-brand isolation
6. Package entitlements enforce (FEATURE_DISABLED)
7. Subscription status transitions (past_due soft / suspended deny)
8. Reseller orgs excluded from Haraka SaaS billing lists/generation
9. Reseller commercial reporting scoped
10. Phase 1–3 regression + ledger count stable (1157)
11. Scenario 7 live evidence when admins/hosts ready
12. Scenario 9 **only after** Orbit Tawk IDs set

---

## App deploy

| Item | Value |
|---|---|
| Migrations | `0080`, `0081` applied (schema deployed) |
| App commit | _pending `git push origin main`_ |
| Vercel | Production follows `main` (historical Phase 1–3 pattern) |

---

## Remaining gaps (do not close Phase 4)

- NHO-12 Partial — Orbit Tawk + scenario 9
- Scenario 7 live isolation pack incomplete (`reseller_admins` empty; Orbit host DNS may be unset)
- Partner legal entity copy still Haraka for synthetic Orbit
- Platform fulfill UI minimal (API-first)
- NHO-2 Partial; WhatsApp deferred
- **Do not start Phase 5**
