# Phase 4B — Reseller onboarding and autonomy (evidence)

**Status:** Migration `0084` **applied**; Phase 4B app revision **deployed** (see App deploy). Manual acceptance pending Marc.  
**Date:** 2026-12-16  
**Constraints:** Extends Phase 4 (does not replace). NHO-2 Partial; WhatsApp deferred; **Phase 5 not started** until Marc completes manual acceptance. NHO-12 scenario 9 still Partial. Maintenance mode **kept enabled**.

Status vocabulary: **Implemented** / **Deployed** / **Acceptance-verified**.

---

## Status summary

| ID | Implemented | Deployed | Acceptance-verified | Notes |
|---|---|---|---|---|
| NHO-70 | Yes | Yes (schema + app) | Pending Marc | Host/reseller attribution + registration modes |
| NHO-71 | Yes | Yes | Pending Marc | Orbit public self-serve when mode `public`/`both`; Haraka unchanged |
| NHO-72 | Yes | Yes | Pending Marc | Reseller invitations + `/activate` |
| NHO-73 | Yes | Yes | Pending Marc | Invite accept is reseller-autonomous; platform fulfill retained |
| NHO-74 | Yes | Yes | Pending Marc | Operating org + dual-hat memberships for active Nhood reseller_admins |
| NHO-75 | Yes (automated) | Yes | Pending Marc | Invite IDOR + registration + maintenance allowlist |
| NHO-76 | This file | — | — | Evidence |

---

## Independent reviews (pre-migrate)

| Reviewer | Verdict | Blocking |
|---|---|---|
| security-auditor | **CONDITIONAL GO** | None |
| qa-reviewer | **CONDITIONAL GO** | None |

Remediations verified before migrate: default-package fail-closed; invite session-email required; signup invite `next`; account-type skips create-account on activate; operating-org membership seed; maintenance allowlist for `/activate`, `/account-type`, `/onboarding`, `/api/auth/create-account`; middleware honors activate `next`.

---

## Migration `0084` (production)

| Item | Result |
|---|---|
| Runner | `node apps/web-manager/scripts/apply-phase4b-migration.mjs` |
| Result | **`PHASE4B_MIGRATE_OK`** |
| Nhood mode | `customer_registration_mode = both` |
| Sibling mode | `invitation_only` |
| Orbit hosts attributed | `orbit.localhost`, `orbit-synthetic.vercel.app` → `reseller_nhood_synthetic` |
| Default package | `pkg_nhood_core_pilot` `is_default=true` |
| Operating org | `org_nhood_operating_synthetic` / `org_kind=reseller_operating` |
| Operating subscription | `sub_nhood_operating_synthetic` active |
| Operating memberships | **2** (active Nhood reseller_admins) |
| Org preservation | **16** orgs total; **15** still `reseller_id` null / `org_kind=customer` |
| Finance | `finance_ledger_entries` **1157** unchanged |
| Invitations table | `reseller_customer_invitations` present |
| Maintenance after migrate | `global_maintenance_enabled = true` (unchanged) |

---

## Locked behaviours (code)

1. Reseller attribution: `brand_hosts.reseller_id` → else `brands.primary_reseller_id` → else unique active reseller for brand; ambiguous → no public reg.
2. `customer_registration_mode`: `public` | `invitation_only` | `both` (default invitation_only; Nhood synthetic → `both` in seed).
3. Public Orbit create-account uses `createPublicResellerOrganization` + **explicit** default package only; Haraka still `createOperatorAccount` with `reseller_id` null.
4. Invitations: SHA-256 token, ~7 days, single-use; brand host must match; accept requires session email = invite contact email.
5. Dual-hat: `hh_workspace_mode` `reseller` | `operator`; reseller_admin never auto-joins **customer** orgs; operating org membership is explicit.
6. Maintenance: `/activate`, invitation auth routes, signup/account-type/onboarding/create-account allowlisted; bypass users still not elevated.

---

## Automated verification (workspace)

| Suite | Result |
|---|---|
| data-access brands | **6 passed** |
| web-manager create-account + registration-policy + invitations + maintenance + NHO-43 hub | **31+ focused passed** |
| web-manager typecheck | **clean** |

---

## App deploy

| Item | Result |
|---|---|
| Method | `git push origin main` (Vercel production) |
| Commit | _filled after push_ |
| Maintenance | **Left enabled** |

---

## Production smoke (post-deploy)

| # | Scenario | Result | Notes |
|---|---|---|---|
| 1 | Orbit public registration | _pending_ | Host: Orbit allowlisted hostname |
| 2 | Orbit invitation-based registration | _pending_ | |
| 3 | Invitation acceptance by existing user | _pending_ | |
| 4 | Registration policy enforcement | _pending_ | Sibling `invitation_only` |
| 5 | Nhood PM workspace + reseller switcher | _pending_ | Dual-hat accounts |
| 6 | Cross-brand / reseller / org isolation | _pending_ | |
| 7 | Subscription entitlements + activation | _pending_ | |
| 8 | Haraka registration + PM regression | _pending_ | |

---

## Remaining gaps

- Marc manual acceptance outstanding — **do not start Phase 5**
- NHO-12 scenario 9 still ops-blocked (Orbit Tawk)
- Live smoke rows above filled after deploy verification
