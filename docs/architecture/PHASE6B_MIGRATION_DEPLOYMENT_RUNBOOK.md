# Phase 6B migration and deployment runbook

Status: executed 2026-12-21. Hosted schema is through `0093`. Global maintenance remains on. Phase 7 is not started.

Haraka is pre-launch. Hosted operational data is synthetic.

Hosted project: `limhbsmlftgiaqxpoxkf`.

## Incompatibility

The hosted membership schema and the new operator-only runtime cannot run together.

| Order | Result |
|---|---|
| Deploy the new app before `0090` | Existing `landlord` / `property_manager` sessions fail `requireOperatorSession`. |
| Apply `0090` before the new app | Existing app still looks for obsolete membership roles. |
| Apply `0089` only | Safer RLS for tenants; old roles remain valid. Not sufficient for the new runtime. |

Cut over in one maintenance window: backup → inventory → migrate `0089`–`0093` → validate → deploy the operator-only app → designate principals → controlled UAT reseed → smoke tests. Keep global maintenance on throughout.

## 1. Pre-migration database backup

Do this before any hosted write.

1. Confirm the project ref from the pooler user and public URL is `limhbsmlftgiaqxpoxkf`.
2. Confirm `platform_runtime_settings.global_maintenance_enabled = true`.
3. Take a vendor backup / snapshot and record timestamp, retention, and restore target. See `docs/partenership/nhood-orbit/runbooks/vendor-backup-restore.md`. PITR status must be confirmed in the dashboard before apply.
4. Take a logical dump of schema and data to an offline location. Do not restore that dump over production.
5. Record pre-apply counts: organizations, memberships by role, platform admins, reseller admins, properties, units, leases, invoices, payments, ledger rows, storage objects.
6. Record current ledger collected / receivable / deposit totals by organization and currency.

If backup or dump fails, stop.

## 2. Read-only principal inventory

Run read-only SQL. Do not guess principals from membership `created_at`.

Inventory:

- Membership counts by `role` and `status`.
- Customer organizations with exactly one active `landlord`.
- Customer organizations with no unique landlord and exactly one active `landlord`/`property_manager`.
- Customer organizations with two or more active operator-equivalent memberships and no unique landlord. These abort `0090` with `ORGANIZATION_PRINCIPAL_BACKFILL_AMBIGUOUS`.
- Customer organizations with no active operator-equivalent membership. These abort `0090` with `ORGANIZATION_PRINCIPAL_BACKFILL_INCOMPLETE`.
- `reseller_operating` organizations, especially `org_nhood_operating_synthetic`.
- Duplicate `platform_operating` or duplicate `reseller_operating` rows.
- Platform and reseller administrator assignments.

Because all existing operational data is synthetic:

- If inventory is unambiguous, apply `0090` as written.
- If inventory is ambiguous or incomplete, do **not** infer a principal from creation date. Stop and choose one approved correction:
  1. Explicitly correct the synthetic memberships so each customer organization has a unique landlord or a unique remaining operator-equivalent, then re-run inventory.
  2. Or, after a successful migrate of unambiguous rows, replace remaining operational data through the approved UAT reseeding process.

Do not change `0090` to pick the oldest membership.

Isolated verification of the migration sequence, including the ambiguity abort, is:

```bash
PHASE6B_ISOLATED_DATABASE_URL=postgres://127.0.0.1:54331/hhousing_phase6b \
  node apps/web-manager/scripts/verify-phase6b-migrations.mjs
```

The script refuses hosted and Supabase URLs.

## 3. Migration order and prerequisites

Prerequisites:

- Separate approval to apply hosted migrations.
- Backup completed.
- Inventory completed and unambiguous, or explicit correction approved.
- Global maintenance remains on.
- Isolated sequence check is green.

Apply in numeric order, each file in its own transaction:

1. `0089_operator_rls_active_memberships.sql`  
   `user_org_ids()` limited to active operator-equivalent memberships on active organizations. Still accepts `landlord` / `property_manager`.
2. `0090_unified_operator_and_principal.sql`  
   Persist `principal_user_id`. Unique landlord, else unique remaining operator-equivalent. Abort on ambiguity. Drop obsolete role checks, rewrite memberships to `operator`, then add `tenant` / `operator` checks. Customer organizations require a principal. `reseller_operating` principals stay nullable until designation.
3. `0091_official_organizations_and_principals.sql`  
   Official `org_kind` values, uniqueness, `is_principal` flags, last-admin safeguards. Reuse `org_nhood_operating_synthetic`.
4. `0092_organization_verification_and_internal_billing.sql`  
   Verification status, official suspend protection, complimentary `official_core` for reseller operating organizations.
5. `0093_workspace_brand_scope_views.sql`  
   Brand-scoped reseller and owner workspace views.

Do not apply a later file if an earlier file fails. `0090` failure must roll back that transaction; memberships remain on the previous role check.

## 4. Principal backfill validation

Immediately after `0090`, before deploy:

```sql
select role, count(*) from organization_memberships group by role;
-- expect only tenant | operator

select id, org_kind, principal_user_id
from organizations
where coalesce(org_kind, 'customer') <> 'reseller_operating'
  and principal_user_id is null;
-- expect zero rows

select membership.organization_id, membership.user_id
from organization_memberships membership
join organizations organization on organization.id = membership.organization_id
where organization.principal_user_id = membership.user_id
  and (membership.role <> 'operator' or membership.status <> 'active');
-- expect zero rows
```

Also confirm:

- `org_nhood_operating_synthetic.org_kind = 'reseller_operating'`.
- `0091` unique indexes exist.
- After `0092`, the Nhood operating organization subscription package code is `official_core`.
- Customer organizations are not assigned `official_core`.
- Attempting to delete a principal membership raises `ORGANIZATION_PRINCIPAL_PROTECTED`.
- Attempting to suspend an official organization raises `OFFICIAL_ORGANIZATION_PROTECTED`.

If validation fails, do not deploy. Restore from the pre-migration backup.

## 5. Application deployment order

After schema validation:

1. Keep maintenance on.
2. Deploy the Phase 6B web-manager build that accepts `operator` only.
3. Do not publish a store mobile build until tenant login smoke tests pass against the migrated schema. The current mobile app is tenant-only and uses the same web APIs.
4. Designate principals:
   - `POST /api/admin/principals` `{ "scope": "platform", "userId": "<active platform admin uuid>" }`
   - `POST /api/admin/principals` `{ "scope": "reseller", "resellerId": "<reseller id>", "userId": "<active reseller admin uuid>" }`
5. Confirm designated principals, not ordinary administrators, own the official operating organizations.

Do not disable maintenance. Do not start Phase 7.

## 6. Controlled UAT reseeding

The replacement seed is `apps/web-manager/scripts/uat-reset/`. It is dry-run by default. Execute only after separate approval:

```bash
node apps/web-manager/scripts/uat-reset/run.mjs
# execute only with both flags, after approval:
# node apps/web-manager/scripts/uat-reset/run.mjs --execute --confirm-live-synthetic-reset
```

The seed writes `operator` memberships, `principal_user_id`, official organizations and designated principals. It preserves platform admins, reseller admins, brands, packages, catalogues and the Nhood operating-org shell. It refuses to run if global maintenance is off.

Use the replacement seed if:

- `0090` aborted on ambiguous synthetic memberships, or
- post-migrate official-org memberships still reflect pre-refactor dual-hat assignments, or
- acceptance needs the five-property French UAT portfolio on the new schema.

Do not use `pnpm seed:demo:wipe`, the Phase 5 Orbit demonstration seed, or account-deletion endpoints as a reset tool.

## 7. Post-deployment smoke tests

All probes stay behind maintenance except allowlisted accounts.

1. Anonymous Haraka and Orbit hosts still rewrite to `/maintenance`.
2. `landlord1@seed.demo` reaches `/dashboard` for Haraka Gestion Kinshasa.
3. `landlord2@seed.demo` reaches Villa Les Acacias and cannot open Horizon.
4. `uat.accountant@seed.demo` can open payments and cannot perform non-finance writes outside ACCOUNTANT.
5. `uat.leasing@seed.demo` can open leases/tenants and is denied invoices without `view_payments`.
6. `tenant1@seed.demo` mobile login succeeds; web `/dashboard` is denied.
7. A dual-role identity with a newer operator membership still reaches tenant mobile APIs for the tenant organization.
8. `admin@seed.demo` after designation sees `/select-workspace` for platform administration and Haraka Property.
9. `admin2@seed.demo` has no automatic operational membership.
10. Designated Orbit reseller principal uses the Orbit host picker, then the official operating workspace.
11. `reseller3@seed.demo` has reseller console access and no automatic operating membership.
12. Owner portal `owner1@seed.demo` sees Horizon only.
13. Forged `hh_workspace_mode` / organization cookies do not grant access.
14. Official organizations are absent from SaaS invoice generation.
15. Customer or reseller sessions cannot set verification.
16. Ledger totals match the pre-apply or reseed reconciliation.
17. `POST /api/profile/delete` returns 409 for a principal and for a platform or reseller administrator.

## 8. Rollback and recovery

`0090` rewrites membership roles and adds principal constraints. There is no safe in-place down migration.

| Failure point | Recovery |
|---|---|
| Backup or inventory failed | Stop. No hosted write. |
| `0089`–`0093` failed and rolled back | Stay on schema `0088`. Do not deploy the operator-only app. |
| Migrations applied, validation failed | Restore the pre-migration backup or PITR to a new database, then recover. Do not guess principals. |
| App deployed, smoke failed | Keep maintenance on. Redeploy the previous app **only if** schema is still `0088`. If `0090` is applied, the previous app is incompatible; restore schema and previous app together from backup. |
| Reseed failed mid-run | Keep maintenance on. Re-run only the approved incomplete-dataset recovery path. Do not mix leftover pre-refactor orgs with the UAT portfolio. |

Never restore over production without a fresh backup of the failed state.

## 9. Manual acceptance accounts and expected permissions

Passwords: `@seed.demo` accounts use `DemoSeed123!` unless rotated. Marc Gmail aliases keep their existing passwords. Full matrix: `docs/testing/ROLE_TEST_ACCOUNTS.md`.

| Account | Surface | Expected |
|---|---|---|
| `landlord1@seed.demo` | `/dashboard` | Principal of Haraka Gestion Kinshasa; Horizon CRUD; ADMIN |
| `landlord2@seed.demo` | `/dashboard` | Principal of Villa Les Acacias |
| `pm1@seed.demo` | `/dashboard` | Team operator; ADMIN; cannot transfer principal unless principal |
| `uat.accountant@seed.demo` | `/dashboard` | ACCOUNTANT: payments, invoices, reports |
| `uat.leasing@seed.demo` | `/dashboard` | LEASING_AGENT: leases and tenants; invoices denied without `view_payments` |
| `marcilungambuyu+haraka-isolation@gmail.com` | `/dashboard` | Haraka Gestion only |
| `uat.palmier.pm@seed.demo` | Orbit `/dashboard` | Palmier only |
| `owner1@seed.demo` | `/owner-portal` | Horizon only |
| `owner2@seed.demo` | `/owner-portal` | Villa Les Acacias only |
| `uat.owner.palmier@seed.demo` | Orbit owner portal | Palmier only |
| `uat.owner.nhood@seed.demo` | Orbit owner portal | Émeraude and Bellevue only |
| `tenant1@seed.demo` | mobile | Horizon A1; no web-manager |
| `tenant2@seed.demo` | mobile | Horizon RDC-02; no web-manager |
| `tenant3@seed.demo` | mobile | Acacias; no web-manager |
| `uat.tenant.palmier@seed.demo` | mobile | Palmier P2; no web-manager |
| `admin@seed.demo` | `/select-workspace` after designation | Platform administration and Haraka Property |
| `admin2@seed.demo` | `/admin` | Ordinary platform admin; no automatic operational membership |
| `marcilungambuyu+admin@gmail.com` | `/admin` | Platform admin |
| `marcilungambuyu+orbit-reseller@gmail.com` | Orbit `/select-workspace` after designation | Reseller administration and official operating workspace |
| `reseller3@seed.demo` | Orbit `/reseller` | Ordinary reseller admin; no automatic operational membership |
| `marcilungambuyu+orbit-sibling@gmail.com` | Orbit `/reseller` | Sibling isolation; no Nhood customer portfolio |

Manual acceptance checklist remains in `docs/architecture/ROLE_OWNERSHIP_WORKSPACE_REFACTOR.md`.
