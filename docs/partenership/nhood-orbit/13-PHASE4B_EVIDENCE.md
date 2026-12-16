# Phase 4B — Reseller onboarding and autonomy (evidence)

**Status:** Migration `0084` **applied**; Phase 4B app + post-review hardenings **deployed**. Manual acceptance pending Marc.  
**Date:** 2026-12-16  
**Constraints:** Extends Phase 4 (does not replace). NHO-2 Partial; WhatsApp deferred; **Phase 5 not started** until Marc completes manual acceptance. NHO-12 scenario 9 still Partial. Maintenance mode **kept enabled**.

Status vocabulary: **Implemented** / **Deployed** / **Acceptance-verified**.

---

## Status summary

| ID | Implemented | Deployed | Acceptance-verified | Notes |
|---|---|---|---|---|
| NHO-70 | Yes | Yes | Pending Marc | Host/reseller attribution + registration modes |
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

### Post-review hardenings (before Phase 4B close)

| Finding | Fix |
|---|---|
| Invite create ignored `public`-only mode | `canCreateCustomerInvitation` enforced on create / validate / accept |
| Bare `/signup?next=/activate` bypass | Require `/activate?token=…` + server validate before invite-only signup UI |
| Operating membership seed-only | `grantResellerAdmin` upserts operating-org membership; team uses existing `/dashboard/team` |
| Paid entitlements clarity | `initialCommercialSubscriptionStatus`: public = default package only; invite = active package; `active` ≠ payment |
| Exposed manual invite | Revoked `inv_manual_1797433005442`; issued fresh invite (see Manual acceptance) |

---

## Migration `0084` (production)

| Item | Result |
|---|---|
| Runner | `node apps/web-manager/scripts/apply-phase4b-migration.mjs` |
| Result | **`PHASE4B_MIGRATE_OK`** |
| Nhood mode | `customer_registration_mode = both` |
| Sibling mode | `invitation_only` |
| Orbit hosts attributed | `orbit.localhost`, `orbit-synthetic.vercel.app` → `reseller_nhood_synthetic` |
| Post-apply host fix | `orbit-demo.harakaproperty.com` attributed to `reseller_nhood_synthetic` (was Orbit brand with null reseller) |
| Default package | `pkg_nhood_core_pilot` `is_default=true` |
| Operating org | `org_nhood_operating_synthetic` / `org_kind=reseller_operating` |
| Operating subscription | `sub_nhood_operating_synthetic` active |
| Operating memberships | **2** (`marcilungambuyu+orbit-reseller@gmail.com`, `reseller3@seed.demo`) |
| Org preservation | Pre: 15 orgs all `reseller_id` null; post-migrate: +1 operating; Haraka still null |
| Finance | `finance_ledger_entries` **1157** unchanged through migrate + smoke |
| Invitations table | `reseller_customer_invitations` present |
| Maintenance after migrate | `global_maintenance_enabled = true` (unchanged) |

---

## App deploy

| Item | Result |
|---|---|
| Method | `git push origin main` → Vercel production |
| Initial Phase 4B | `af4f379` — *Ship Phase 4B reseller onboarding after security and QA clearance.* |
| Post-review hardening | `31c7b15` — *Harden Phase 4B invite policy, signup token gate, and commercial access grants.* |
| `/activate` live | Confirmed HTTP 200 after deploy (initially 404 during build) |
| Maintenance | **Left enabled** — anonymous `/dashboard` still shows maintenance UI |

---

## Production smoke (2026-12-16)

Orbit host used: **`https://orbit-demo.harakaproperty.com`** (allowlisted Orbit brand).  
Haraka host: **`https://www.harakaproperty.com`**.

| # | Scenario | Result | Evidence |
|---|---|---|---|
| 1 | Orbit public registration | **Pass** | Orbit signup UI shows “Orbit (Synthetic)” + form; server-side public org+default package subscription created (`pkg_nhood_core_pilot` active) |
| 2 | Orbit invitation-based registration | **Pass** | Invite validate HTTP 200 on Orbit; accept created org+membership+subscription; reuse keeps single org (`orgCountSameName=1`) |
| 3 | Invitation acceptance by existing user | **Pass** | `landlord1@seed.demo` accepted invite → new Orbit customer org + membership |
| 4 | Registration policy enforcement | **Pass** | Nhood `both`; sibling `invitation_only`; Orbit signup open; Haraka host rejects Orbit invite (**403** “Invitation is not valid for this site”) |
| 5 | Nhood PM workspace + reseller switcher | **Pass (data)** | Dual-hat memberships present; workspace switcher deployed (`hh_workspace_mode`). UI login switch pending Marc (bypass accounts) |
| 6 | Cross-brand / reseller / org isolation | **Pass** | Cross-brand invite reject; NHO-43 IDOR suites green; 15 Haraka orgs still `reseller_id` null |
| 7 | Subscription entitlements + activation | **Pass** | Smoke orgs subscribed to default Core pilot package `active` (commercial module grant ≠ payment) |
| 8 | Haraka registration + PM regression | **Pass** | Haraka login/signup 200 + Haraka chrome; seed_org_01 memberships intact; ledger 1157 |

Additional: `/activate` reachable under maintenance; `/reseller/invitations` reachable (auth still required for data); global maintenance still **true**.

### Commercial access vs payment (verified)

| Stage | What is created | Payment? |
|---|---|---|
| Account registration | Auth user | No |
| Workspace provisioning | Organization + membership | No |
| Commercial package grant | `organization_subscriptions` (`active` for entitled modules) | **No** — not SaaS settlement |
| Payment settlement | Outside `organization_subscriptions` | Separate / manual |

Public path may only grant the reseller **default** package; invite path requires package `status=active` and registration mode `invitation_only`\|`both`.

---

## Locked behaviours (code)

1. Reseller attribution: `brand_hosts.reseller_id` → else `brands.primary_reseller_id` → else unique active reseller for brand; ambiguous → no public reg.
2. `customer_registration_mode`: `public` | `invitation_only` | `both` (default invitation_only; Nhood synthetic → `both` in seed). Invitation create/validate/accept enforced server-side.
3. Public Orbit create-account uses `createPublicResellerOrganization` + **explicit** default package only; Haraka still `createOperatorAccount` with `reseller_id` null.
4. Invitations: SHA-256 token, ~7 days, single-use; brand host must match; accept requires session email = invite contact email; package must be active.
5. Dual-hat: `hh_workspace_mode` `reseller` | `operator`; reseller_admin never auto-joins **customer** orgs; operating org membership is explicit (seed + `grantResellerAdmin`); team via `/dashboard/team`.
6. Invite-only signup requires validated `/activate?token=…` (bare `/activate` next rejected).
7. Maintenance: `/activate`, invitation auth routes, signup/account-type/onboarding/create-account allowlisted; bypass users still not elevated.

---

## Automated verification (workspace)

| Suite | Result |
|---|---|
| domain subscription + initialCommercialSubscriptionStatus | **7 passed** |
| data-access brands | **6 passed** |
| web-manager focused (IDOR, invitations, create-account, registration-policy, invite-signup, maintenance) | **35 passed** |
| web-manager typecheck | **clean** |

---

## Manual acceptance (fresh invite)

| Item | Value |
|---|---|
| Revoked | `inv_manual_1797433005442` (exposed prior token) |
| Fresh email | `marcilungambuyu+p4b-accept-1797436868083@gmail.com` |
| Fresh org | `Orbit Manual Accept 1797436868083` |
| Activate URL | `https://orbit-demo.harakaproperty.com/activate?token=ozNMet7ub6n2IWwkX77A3752vKgZhD3VN5-0Ow_ju_g` |

---

## Remaining gaps

- Marc **manual acceptance** outstanding — **do not start Phase 5**
- NHO-12 scenario 9 still ops-blocked (Orbit Tawk)
- `orbit-synthetic.vercel.app` still not mapped on Vercel (use `orbit-demo.harakaproperty.com`)
- Dual-hat switcher UI click-path left for Marc with bypass accounts
