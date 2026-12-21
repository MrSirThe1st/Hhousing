# Role, ownership, official organization and workspace refactor

Status: implemented in code. Migrations `0089`–`0093` are prepared and **not applied**. Hosted data was not reseeded. Maintenance remains on. Phase 7 was not started. Coordinated apply order is in `docs/architecture/PHASE6B_MIGRATION_DEPLOYMENT_RUNBOOK.md`.

Haraka is pre-launch. Obsolete `landlord` / `property_manager` membership roles are replaced. Runtime ownership is `organizations.principal_user_id`. Membership `created_at` is never used to infer the organization principal.

## Architecture

- Membership roles: `operator` | `tenant`.
- Organization Owner / Team Member are product labels derived from principal status and assigned team functions.
- Team functions remain `LEASING_AGENT`, `ACCOUNTANT`, `MAINTENANCE_MANAGER`, `ADMIN`.
- Property Owner access stays in `owners` / `owner_portal_accesses`.
- Platform and reseller administrators stay in `platform_admins` / `reseller_admins`.
- Official organizations: exactly one `platform_operating` org and one `reseller_operating` org per reseller. The existing Nhood operating organization is reused.
- Designated principals are stored as `platform_admins.is_principal` and `reseller_admins.is_principal`. Application code does not hardcode principal emails.
- Other administrators do not automatically receive operational memberships.
- Verification is platform-controlled and never grants permissions or entitlements.
- Official organizations are excluded from commercial SaaS billing and billable customer usage. Reseller operating orgs keep entitlement architecture through an internal complimentary full-Core package.

## Migrations (do not apply without separate approval)

1. `0089_operator_rls_active_memberships.sql` — `user_org_ids()` limited to active operator memberships on active organizations.
2. `0090_unified_operator_and_principal.sql` — persist principal, rewrite membership roles, protect principal membership.
3. `0091_official_organizations_and_principals.sql` — `org_kind` includes `platform_operating`, unique official orgs, principal designation flags, last-admin safeguards.
4. `0092_organization_verification_and_internal_billing.sql` — verification status, official-org suspend protection, complimentary `official_core` assignment for reseller operating organizations.
5. `0093_workspace_brand_scope_views.sql` — JWT-readable brand-scoped reseller and owner workspace views.

Apply in numeric order after approval. `0090` one-time principal backfill uses a unique landlord when present, otherwise a unique remaining operator-equivalent membership. Ambiguous customer organizations abort the migration. `reseller_operating` organizations keep a nullable principal until explicit designation. Customer organizations require a principal. Runtime never infers ownership from `created_at`.

## Principal designation

After migrations:

```bash
# Application designation is POST /api/admin/principals
# { "scope": "platform", "userId": "<active platform admin uuid>" }
# { "scope": "reseller", "resellerId": "<reseller id>", "userId": "<active reseller admin uuid>" }
```

The designated Haraka principal receives ownership of `org_haraka_operating` (`Haraka Property`). The designated reseller principal receives ownership of that reseller’s official operating organization.

Organization principal transfer: `POST /api/organization/principal` with `{ "userId": "<active operator uuid>" }`. Only the current principal may transfer. The principal membership cannot be deleted or inactivated.

## Workspace selection

- Brand-specific `/login`.
- Workspaces are resolved from validated platform admin, reseller admin, active operator memberships and owner portal grants.
- One workspace → direct redirect.
- Two or more → `/select-workspace`.
- Invitation/activation `next` paths are honored.
- Multi-organization operators keep the existing organization selector.
- `hh_workspace_mode` and organization cookies are hints only. Every protected request revalidates assignment and scope.
- Switching does not require logout. The existing switcher is extended across admin, reseller, dashboard and owner portal headers.

## Step-up authentication

Sensitive administrative operations currently rely on an authenticated platform-admin or reseller-admin session plus server-side authorization. Step-up authentication was evaluated and **not introduced**.

Scope if later approved:
- platform principal transfer
- reseller principal transfer
- organization verification
- official organization status changes
- last-admin revocation attempts

Dependencies before introducing a new mechanism:
- existing Supabase session / MFA capability
- audit logging of the elevated action
- fail-closed behavior when the step-up challenge cannot be completed
- no change to tenant mobile authentication

## UAT seed

Replacement seed scripts under `apps/web-manager/scripts/uat-reset/` were updated for operator memberships, `principal_user_id`, official orgs and designated principals. The five-property UAT portfolio is preserved. The seed was **not executed**.

## Manual acceptance (after migration + seed approval)

1. Independent landlord managing own properties (`landlord2` / Villa Les Acacias).
2. Property management agency (`landlord1` / Haraka Gestion Kinshasa).
3. Mixed owned and third-party properties in one organization.
4. Principal transfer on Team page, then confirm previous principal no longer has owner-only controls.
5. Restricted accountant / leasing functions.
6. Designated Haraka principal: picker shows platform administration and Haraka Property.
7. Designated Orbit principal: picker shows reseller administration and official operating workspace.
8. Ordinary admins (`admin2`, `reseller3`) have no automatic operational membership.
9. Operator with separate owner portal access sees both workspaces.
10. Multi-organization operator still uses the organization selector.
11. Tenant with an operator membership in another organization remains tenant-only on mobile.
12. Cross-brand, cross-reseller and cross-organization isolation.
13. Forged `hh_workspace_mode` / organization cookies do not grant access.
14. Revoked or inactive assignments lose workspace access.
15. Ledger totals unchanged for UAT finance scenarios.
16. Official organizations absent from SaaS invoices and reseller commercial usage.
17. Customers and reseller admins cannot set verification.
18. Workspace switch without reauthentication.

## Specialist reviews

Remaining-gap review on 2026-12-21:

- Backend: PASS WITH NOTES. Account deletion, principal protection, tenant finalize, and migrations `0089`–`0093` match the reviewed requirements in code. Isolated verifier reprinted `PHASE6B_MIGRATION_CHECK_OK`. Hosted apply remains untested.
- Finance-auditor: PASS WITH NOTES. Ledger, deposit liability, and closure snapshots remain intact. Official-org SaaS exclusion and complimentary `official_core` assignment are in the prepared apply path. Lease-create posting remains a pre-existing non-atomic residual.
- Mobile: PASS WITH NOTES. Tenant session resolution ignores a newer operator membership. Phone, OTP, invitation accept, and later session extraction share org-status and brand checks. Untested live: real Supabase magic-link OTP and device login.
- Security-auditor: PASS WITH NOTES. No confirmed exploitable vulnerability. Residual: JWT RLS is membership-scoped rather than host-scoped; any active platform admin can designate a principal; dashboard `finances` is broader than `VIEW_PAYMENTS` for custom function combinations; step-up authentication is documented only.
- QA: CONDITIONAL GO for final approval, not deployment. Automated checks passed. Hosted inventory, migrations, replacement seed, and manual acceptance remain unexecuted.

## Remaining risks

- Migrations are unapplied; production still has the previous schema until approved apply.
- Replacement UAT seed is prepared and not executed.
- Step-up authentication is documented only.
- Workspace listing at login, OAuth, desktop and middleware is brand-scoped and fail-closed when the request brand cannot be resolved. Page and API handlers still revalidate assignment and scope.
- `0090` principal backfill aborts if a customer organization has multiple operator-equivalent memberships and no unique landlord, or if a customer organization has no active operator-equivalent membership. Review synthetic customer data before apply. Do not infer a principal from `created_at`. If hosted inventory is ambiguous, correct the synthetic memberships explicitly or replace operational data through the approved UAT reseeding process after a successful migrate.
- Lease-create payment and ledger posting remain non-atomic. This is a pre-existing finance residual, not introduced by this refactor.
- JWT RLS remains membership-scoped rather than host-scoped. Application handlers revalidate brand.
- Any active platform admin can designate a principal. Step-up authentication was evaluated and not introduced.
- After migrate, designate principals and run the replacement seed before treating official operating memberships as cleaned.
- `0090` leaves `reseller_operating.principal_user_id` nullable until designation. Customer organizations still require a principal.
- Due planned move-outs are completed by `/api/internal/move-outs/apply-due`, not by GET handlers.
- Official organization principal transfer uses platform/reseller designation, not the customer organization principal API.
- Complimentary `official_core` packages are internal and cannot be assigned to customer organizations.
