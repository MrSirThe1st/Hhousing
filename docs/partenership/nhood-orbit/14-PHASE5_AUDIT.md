# Phase 5 audit and implementation

Date: 2026-12-16. Hardening recorded 2026-12-18. Production apply the same day on Supabase project `limhbsmlftgiaqxpoxkf`. Phase 6 was not started. The Orbit demonstration seed was not run. Platform maintenance mode stayed enabled (`global_maintenance_enabled` true). Evidence: `15-PHASE5_EVIDENCE.md`.

## Outstanding Phase 4 and 4B acceptance

These items stay open. This phase did not re-run them and does not mark them passed.

- NHO-70–75 are implemented and deployed. Manual acceptance is still pending Marc. The fresh invite and activate URL are in `13-PHASE4B_EVIDENCE.md`.
- The dual-hat workspace switcher click-path is not UI-verified.
- NHO-12 / scenario 9 remains Partial (Orbit Tawk).
- `orbit-synthetic.vercel.app` is unmapped. NHO-2 remains Partial. WhatsApp stays deferred.
- `12-PHASE4_EVIDENCE.md` still says the app commit is pending. `13-PHASE4B_EVIDENCE.md` is the later source for deploy status.

## NHO-37 — Mixed-use properties

**Status:** Implemented in code, not applied.

`properties.use_class` is `residential` or `mixed_use` (default `residential`). `units.use_class` is `residential` or `retail` (default `residential`). Create and PATCH accept the value. Omitting it on PATCH keeps the stored value. Writing a non-default value before `0085` exists returns HTTP 503. This is not CAM/NNN and does not add a commercial lease product.

## NHO-38 — Demo dataset

**Status:** Procedure verified on an isolated database. Not executed on production or on the Orbit demonstration database.

Additive French 10-unit mixed-use property for `org_nhood_operating_synthetic` only. Idempotent on `prp_nhood_orbit_demo_10`. Dry-run prints `PHASE5_DEMO_DRY_RUN` and opens no connection. On 2026-12-18 the script was executed twice against the disposable local database after `0085`. The first run printed `PHASE5_DEMO_INSERTED`. The second printed `PHASE5_DEMO_ALREADY_PRESENT`. The check showed 10 units, one retail unit, and property `use_class` `mixed_use`. Production seed is still not approved. See `runbooks/phase5-orbit-demo-seed.md`. The seed does not insert leases, tenants, documents, or ledger rows.

## NHO-39 — CSV migration

**Status:** Implemented in code. Finance review approved the writer. Verified on an isolated database. Not applied to production.

`POST /api/imports/csv` validates the whole file first. Any invalid row rejects the import before writes. One `runFinanceTransactionFromEnv` wraps the commit. `0086` stores the batch and external keys. Replay of the same idempotency key returns the stored report and does not post again. A duplicate external key rejects the transaction.

Opening receivables are issued rent invoices (`amount_paid` 0) so the existing invoice and payment allocation can collect them. A payment-sourced charge or an existing invoice for that lease and period is rejected. No second rent payment row is inserted. Opening deposits are one paid `paymentKind=deposit` payment plus the existing deposit-liability ledger post. USD and CDF stay on the row. There is no FX conversion.

`createLease` now stays on the checked-out connection when that connection already has `release()`, so the lease, invoice, and deposit commit or roll back together. Finance review closed the earlier blocker on that point.

Import returns HTTP 503 when `0086` is not applied.

Isolated-database result (2026-12-18, local Postgres 14, not production): an invalid EUR row rejected the import and left zero properties. A valid import posted one USD issued rent invoice (`amount_paid` 0, period 2026-01) and one CDF paid deposit. Ledger categories were `rent_charge` in USD and `deposit_received` in CDF. Allocating a later paid USD rent payment collected the opening invoice to `amount_paid` 250. Replaying the same idempotency key returned `replayed: true` and left one invoice. Two concurrent imports of one key produced exactly one replay and one invoice.

## NHO-47 — Data export

**Status:** Deployed. Production `seed_org_01` export returned a ZIP after `e15977c`. Synthetic document URLs are withheld on the manifest. Manual acceptance still open.

`GET /api/exports/portability` returns a ZIP to the authenticated operator. The manifest includes properties, units, tenants, leases, invoices, payments, ledger entries, document metadata, and maintenance requests, plus the file bytes that passed the path checks. Counts above the caps return HTTP 413 and no ZIP. Withheld photos are listed on the manifest so the omission is explicit.

The caller needs the documents and billing entitlements, `VIEW_DOCUMENTS`, and `VIEW_PAYMENTS`. Property ids come from the session portfolio scope, and every query also filters `organization_id`. Document paths are decoded once, must stay under that organization, and a `..` segment rejects the export. A maintenance photo is downloaded only when the decoded key is `{organizationId}/maintenance/{rest}` and the raw stored string is not also on a `maintenance_requests` row in another organization. A user id, including a user who belongs to two organizations, does not establish organization ownership. User-prefix keys are withheld. An unsafe or contested organization-scoped path rejects the whole export with HTTP 422 and does not reveal the path.

New operator and tenant maintenance writes reject a photo that does not decode to this organization's maintenance folder. Signed maintenance URLs are issued only for that same shape. `0087_maintenance_photo_org_prefix.sql` adds storage policies for `{organizationId}/maintenance/{userId}/...` and leaves the existing `{userId}/...` policies in place. It is prepared and was not applied. New uploads use the organization prefix, so they fail storage row-level security until `0087` is applied. Apply `0087` before deploying the upload change.

Historical photos stored as `{userId}/...` stay in the bucket and are not signed or exported. A later reviewed copy can move a legacy object into `{organizationId}/maintenance/{userId}/...` and update `photo_urls` only when that raw string is not stored by another organization. That copy is not part of this change.

Cross-organization comparison uses `canonicalMaintenancePhotoKey`. A raw path, a percent-encoded path, a `storage://` reference, and a signed URL of the same object contest as one key. A user-prefix URL does not contest the organization-scoped object. Traversal still rejects the export.

Isolated-database result: an export scoped to one property omitted the other property. The manifest included the USD invoice, the CDF payment, and both ledger currencies. It included `{org}/maintenance/user-shared/photo.jpg` and `{org}/leases/bail.pdf`. It withheld `user-shared/1710000000-abc.jpg` even though the other organization stored the same string.

Owner-only documents and documents with no attachment are not in this package. Existing finance CSV and owner CSV exports are unchanged. Regression tests cover one user belonging to two organizations.

## NHO-48 — Tasks and communications

**Status:** Operator web re-enabled. Tenant mobile inbox stays off.

`tasksCalendar` and operator `messaging` are no longer deferred. Item routes for tasks, calendar events, and operator messages call the deferred guard. Messages stay behind `MESSAGE_TENANTS`, the tasks/comms entitlement, and portfolio scope. `syncSystemTasks` was left at its existing cap and is not run on dashboard render.

`tenantMessaging` stays deferred. Mobile conversation list, detail, and send return HTTP 403. No new communication product was added. Email and WhatsApp behaviour was not changed.

## NHO-49 — Maintenance

**Status:** Existing request-to-resolution path. Not a full module claim.

Operator statuses remain `open` → `in_progress` → `resolved` or `cancelled`. A unit test covers resolve and `resolvedAt`.

Gaps that this phase does not build:

- A prestataire is not linked to the ticket.
- The request has no cost field.
- There is no separate `closed` status.
- There is no maintenance email or notification.
- Status changes are operator actions, not an automated state machine.
- Tenant mobile maintenance stays outside the current tenant release.

Platform maintenance mode stays enabled. Live dashboard checks need a bypass user.

## NHO-57 — Portfolio and occupants

**Status:** Verified against the existing product. No rebuild.

| Area | Result |
|---|---|
| Organization → property → unit | Already implemented |
| Use class | Added in NHO-37; editable after create |
| Size and occupancy | Partial (size and bedroom count exist; occupancy history is partial) |
| Ownership | Implemented |
| Individual occupants and invite | Implemented |
| Corporate occupants and guarantors | Outside the pilot |
| Identity documents | Partial |
| Move-in / move-out | Partial (existing move-out close remains) |
| Tenant portal | Mobile-only; inbox stays out of this release |

No Building table was added.

## NHO-60 — Retention and deletion

**Status:** Temporary fail-closed safeguard in place. Permanent remediation is not approved for implementation.

`POST /api/profile/delete` used to delete every organization where the caller has role `landlord`, including `finance_ledger_entries`, invoices, payments, and move-out rows. There is no step-up and no filter for `reseller_operating` or reseller-managed organizations. Storage objects were not deleted, so a successful wipe would leave orphaned files. The landlord branch also deletes from `applications`, while the real table is `listing_applications`. That statement was not renamed. Renaming it would let the wipe commit.

On 2026-12-18 the landlord path rolls back and returns HTTP 409 `ACCOUNT_DELETION_UNAVAILABLE` when the caller is landlord of one or more organizations. The return happens before any delete and before `auth.admin.deleteUser`. Organizations and financial rows stay. A caller who is not a landlord still follows the existing membership and auth-user deletion path. Tenant account deletion remains the separate 30-day grace path in `tenant-delete-account.ts` and was not changed.

Security review and finance review both approved this temporary safeguard. Finance: physical deletion of ledger rows, deposit history, and move-out snapshots conflicts with ledger immutability and retained closure history. The immutability trigger is `BEFORE UPDATE` only, so a `DELETE` is not stopped by that trigger. The safeguard avoids that delete.

The permanent plan is `runbooks/phase5-account-deletion-remediation.md`. It separates login removal from organization removal, names one organization, refuses reseller-managed and `reseller_operating` organizations, keeps ledger, deposits, invoices, payments, and move-out snapshots, deactivates instead of dropping the organization, and cleans storage only from known organization paths. Security review says that plan is not ready to implement until it also deletes the wipe SQL (and does not repair it), requires a server-side step-up, and refuses to delete the auth user while a `reseller_admins` or `platform_admins` row exists.

## Isolated database

A local Postgres 14 cluster was created with `initdb`, listened on `127.0.0.1:54329`, and was not the Supabase `DATABASE_URL`. `0085` and `0086` applied there. `0087` was not applied. `0082` did not apply on Postgres 14 because of `security_invoker`; that migration was not required for these checks. The cluster was stopped after the run. The integration test skips unless `PHASE5_ISOLATED_DATABASE_URL` is set, so the default suite does not open a database.

## Pre-existing test failures

The same 10 web-manager failures occur on commit `1390002` (the pre-Phase 5 HEAD, "Record Phase 4B hardening deploy commit in evidence") and on this tree. They are not Phase 5 regressions. Their expectations were not changed.

- `owner-portfolio-view.test.ts` expects `paidAmount` 1000 and receives 0. The fixture payments are dated 2026-01-01. The view totals the current month, and this run is 2026-12-18, so January rent is outside the window. The ledger-overlay test in the same file passed. The assertion no longer proves deposit exclusion for a past month. Product behaviour for the current month is unchanged by Phase 5.
- `tenant-delete-account.test.ts` expects `graceDaysRemaining` 30 and receives 0. The mock `deletionRequestedAtIso` is 2026-08-03, which is more than 30 days before 2026-12-18. The separate test that computes a scheduled date from grace days passed. Tenant deletion code was not changed.
- Six `POST` tests in `organizations/members/route.test.ts` and two update tests in `properties/[id]/client/route.test.ts` throw because `cookies()` runs outside a Next.js request store. The stack is `rejectIfIndividualExperience` → `getPlatformExperienceForSession` → `getServerOperatorContext` → `getDashboardRequestContext` → `getServerAuthSession` → `createSupabaseServerClient`. GET tests that do not take that path passed. The same failure exists on `1390002`. Production requests run inside Next's request store. This is a harness failure, not evidence that those routes fail for users, and Phase 5 did not introduce it.

On 2026-12-18 the suite was 412 passed, 10 failed, 3 skipped. The skipped file is the isolated-database test. data-access vitest was 51 passed. web-manager lint and typecheck were clean. mobile-tenant typecheck was clean after the upload signature change.

## Sitemap DNS

`apps/web-manager/src/app/sitemap.ts` catches listing-query errors and logs "Failed to build dynamic sitemap urls". A sandboxed `next build` could not resolve `aws-1-eu-central-1.pooler.supabase.com` (`ENOTFOUND`) because the sandbox blocks that lookup. The build still completed because the error is caught. A later `next build` with network access generated `/sitemap.xml` and did not log that error. The host resolves when DNS is allowed. Sitemap behaviour was not changed.

## Final checks before production apply (2026-12-18)

Security review approved the canonical-key comparison and the `0087` select policy. QA review approved the deploy checks. Neither review found a blocking exposure.

`0087` was applied on disposable Postgres `127.0.0.1:54330` after `0045` and `0068`, using Supabase's `storage.foldername` (every segment except the file name). A member could upload, download, and update `{org}/maintenance/{their user id}/photo.jpg`. The other organization could not upload or download it. A member could not write under another user id. The legacy `{user id}/file` object stayed readable by its owner and hidden from the other user. The service role could read the new prefix.

Production read, role `postgres` with `rolbypassrls`, database `postgres` on `aws-1-eu-central-1.pooler.supabase.com`: 19 organizations, 1157 ledger entries, 0 maintenance requests, 0 photo references, 0 objects in `maintenance-photos`. No existing photo becomes inaccessible, so no copy or move is required before deploy. Nothing was deleted, moved, or exposed.

Backup: `wal_level=logical`, `archive_mode=on`, server 17.6. A schema-only dump of `public` is at `/tmp/hhousing-phase5-pre-0085-schema.sql` (209217 bytes), taken with `pg_dump` 17 before any production DDL. Dashboard PITR retention is still the open NHO-2 item. Rollback if a later apply must be undone:

```sql
drop policy if exists "maintenance_photos_insert_org_prefix" on storage.objects;
drop policy if exists "maintenance_photos_select_org_prefix" on storage.objects;
drop policy if exists "maintenance_photos_update_org_prefix" on storage.objects;
drop policy if exists "maintenance_photos_delete_org_prefix" on storage.objects;
drop table if exists data_import_keys;
drop table if exists data_import_batches;
alter table units drop column if exists use_class;
alter table properties drop column if exists use_class;
```

## Production apply (2026-12-18)

Project reference `limhbsmlftgiaqxpoxkf` was confirmed from the pooler username and from `NEXT_PUBLIC_SUPABASE_URL` before any write. Host `aws-1-eu-central-1.pooler.supabase.com`, database `postgres`.

A custom-format dump of `public`, including data, is `/tmp/hhousing-phase5-pre-0085-data.dump` (487,673 bytes). Restoring it onto a disposable Postgres 17 recovered 19 organizations, 1,157 ledger entries, 10 invoices, and 897 payments. The ledger amount sum was `1227650708.11`. Policy errors on that restore were the missing local `authenticated` role, not missing financial rows.

`0085`, `0086`, and `0087` then committed in one transaction on the session pooler. After commit the same counts and ledger sum were unchanged. All 34 properties and 151 units have `use_class` `residential`. Import tables are empty. The four organization-prefix storage policies and the legacy owner-read policy are present. Maintenance stayed enabled.

Rollback, if a later decision undoes the schema:

```sql
drop policy if exists "maintenance_photos_insert_org_prefix" on storage.objects;
drop policy if exists "maintenance_photos_select_org_prefix" on storage.objects;
drop policy if exists "maintenance_photos_update_org_prefix" on storage.objects;
drop policy if exists "maintenance_photos_delete_org_prefix" on storage.objects;
drop table if exists data_import_keys;
drop table if exists data_import_batches;
alter table units drop column if exists use_class;
alter table properties drop column if exists use_class;
```

The database password that appeared in an earlier local command log could not be rotated from this machine. There is no Supabase management token and no Vercel project link. Rotation remains a manual dashboard step. Do not record the password in this file.

## Maintenance bypass policy (2026-12-19)

Production `maintenance_bypass_users` had RLS enabled. `maintenance_bypass_select_own` allowed `user_id = auth.uid()`. `deny_maintenance_bypass_writes` was restrictive `FOR ALL` with `USING (false)`. Because `FOR ALL` includes `SELECT`, the deny hid the caller's own row and the maintenance gate never opened.

`0088_maintenance_bypass_select_own.sql` keeps select-own and replaces the blanket deny with restrictive insert, update, and delete policies for `authenticated`. The table owner still manages the allowlist. Bypass still only skips the maintenance gate.

Isolated verification on disposable Postgres printed `BYPASS_POLICY_OK`. Security review approved the policy with no blocking finding. Residuals: an allowlisted user can read their own `note`; `0088` does not revoke table grants or force RLS; `TRUNCATE` is outside RLS and is not exposed by the Data API.

`0088` was applied to `limhbsmlftgiaqxpoxkf` in one transaction. After apply, `landlord1@seed.demo` reached the Haraka dashboard. `/api/admin/maintenance` returned 403. The allowlist stayed at 15 rows. Global maintenance stayed enabled.

Rollback, if the gate must close again:

```sql
drop policy if exists "deny_maintenance_bypass_insert" on public.maintenance_bypass_users;
drop policy if exists "deny_maintenance_bypass_update" on public.maintenance_bypass_users;
drop policy if exists "deny_maintenance_bypass_delete" on public.maintenance_bypass_users;
-- Recreate deny_maintenance_bypass_writes from 0083 only if the gate must close again.
```

Operator smoke after `0088` is in `15-PHASE5_EVIDENCE.md`. Collection, portability export, and Haraka `GET /api/tasks` did not pass on the first post-`0088` smoke.

## Production smoke fixes (2026-12-19)

The first collection 500 was a payment update on a read-only pooler session, reported as a ledger failure. Isolated collection had passed on a writable local database with an explicit period. `e15977c` matches a null `charge_period` to the due-date month, skips invoice allocation for deposits, forces finance transactions read-write, and logs the transactional error. Production re-smoke collected the USD 25 opening receivable, settled the invoice, posted one ledger credit, and left that credit unchanged on a second mark-paid.

`seed_doc_000001` is synthetic `https://seed.demo` data. The export now withholds missing or non-storage document references on the manifest and still rejects unsafe and cross-organization paths. Production re-smoke returned a ZIP with 26 withheld documents and the owned files included.

Haraka `GET /api/tasks` failed earlier while system-task sync wrote on a read-only session. The route now returns a JSON 500 if that path throws. Production re-smoke returned 200, created a task, completed it, and refreshed reminders.

Mobile maintenance bypass now accepts a validated Bearer token only on `/api/mobile`. Bypass tenant lease and maintenance reads passed. An ordinary tenant stayed 503. Bypass did not grant the deferred inbox or operator APIs.

`reseller3@seed.demo` messaging 403 is the existing empty-function deny for a non-owner `property_manager`. The authorized Orbit operator login was not available, so that messaging check is still open. Manual acceptance stays open.

## What was not done

- The Orbit demonstration seed was not executed on production.
- Platform maintenance mode was not turned off.
- The exposed database password was not rotated.
- The permanent account-deletion design was not implemented.
- Phase 6 was not started.
- Phase 4 and 4B manual acceptance remains open.
