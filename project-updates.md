# Project Updates

Use this file as the first project memory source before searching the codebase.

## 2026-12-29
- Type: Deploy (maintenance photo tenant upload, migration 0098)
- Description: Applied approved `0098` on `limhbsmlftgiaqxpoxkf` after a logical dump. Tenant maintenance-photo policies now allow `{organizationId}/maintenance/{userId}/...` for active tenants, all remaining JWT photo policies reject suspended users, and the legacy `{auth.uid()}/...` policies were dropped after confirming production had no photo objects and the API already rejected user-prefix paths. Tenant create now requires the attachment path to belong to the caller. `user_org_ids()` stays operator-only and the bucket stays private. `main` includes the ownership and suspension checks; Vercel deployed that backend. Maintenance stayed off. No EAS build.
- Impact: hosted storage policies and helpers `user_tenant_org_ids()` / `user_is_suspended()`; tenant maintenance create ownership check; production maintenance photo upload and signed retrieval. Mobile retry reuse and cancel cleanup remain in source for the next binary.
- Tests: Production `tenant1@seed.demo` submitted maintenance without photos (`mnt_1798553355239_z2iqq2hd_4h1m`) and with a photo (`mnt_1798553358719_fzx45n50_c02w`). Signed attachment retrieval returned HTTP 200. `tenant3@seed.demo` received 404 for the photo request. Another user's same-org path was rejected with 400. Cross-tenant and legacy-prefix uploads were denied, and the public object URL stayed closed. `global_maintenance_enabled` remained false. Pre-apply dump: `/Users/marcim/hhousing-backups/limhbsmlftgiaqxpoxkf-pre-0098-20261229.dump`. Live suspended-user upload was not exercised because production currently has 0 suspended users.

## 2026-12-29
- Type: Fix (Mon Espace maintenance photo upload; migration prepared, not applied)
- Description: Tenant maintenance photo uploads failed because `0089`/`0090` limited `user_org_ids()` to operators, while `0087` organization-prefix storage policies still required that helper. Mobile continues to upload `{organizationId}/maintenance/{userId}/...` with the tenant JWT. Prepared `0098` adds a tenant-only helper and storage policies for that path. `user_org_ids()` stays operator-only, the bucket stays private, and signed reads stay on the service role. The mobile form now reuses an uploaded object path on retry and deletes unused uploads on cancel. `0098` was not applied. No deploy or EAS build.
- Impact: `db/migrations/0098_maintenance_photo_tenant_org_prefix.sql`; `apps/web-manager/scripts/verify-0098-storage-policies.mjs`; Mon Espace maintenance submit and photo upload helpers. Hosted storage policies unchanged until `0098` is approved and applied.
- Tests: Isolated policy script printed `STORAGE_POLICY_OK`, including the post-`0090` tenant denial and the post-`0098` isolation checks. Mobile tests: 18 passed. Targeted maintenance, lease, photo-scope and signed-URL tests passed. `pnpm lint`, `pnpm typecheck` and `pnpm build` passed. `pnpm test`: 644 passed, 4 skipped, 3 pre-existing suite load failures and 2 pre-existing Messages 403s. `pnpm -C apps/mobile-tenant typecheck` passed. Production photo submit was not retried because `0098` is unapplied and production writes were not approved. Security review: PASS WITH NOTES.

## 2026-12-29
- Type: Mobile (Mon Espace UI, navigation and cache consistency)
- Description: Maintenance and Prestataires now open as root stack screens so back and swipe return to the originating tab. Secondary headers, buttons and spacing follow Parameters. Home, Profile, Payments, Maintenance and Prestataires show cached data immediately, refresh in the background, keep content on temporary network failure, and support native pull-to-refresh. Cached tenant data is user-scoped and cleared on logout or account switch. Blocking loads use the four-square animation; buttons and pull-to-refresh keep the circular spinner. Mobile Money checkout stayed disabled. No rebuild, deploy or store submission.
- Impact: `apps/mobile-tenant` navigation, shared UI, query cache and tenant screens. Native SecureStore session storage is unchanged.
- Tests: `pnpm -C apps/mobile-tenant typecheck` passed. Mobile tests: 15 passed. Expo web covered language, French/English login, forgot-password, dark mode, four-square init and logged-out Maintenance/Prestataires redirects. Android emulator Expo Go covered language and login. Authenticated layouts, swipe-back, pull-to-refresh and account isolation still need physical-device checks. iOS Expo Go on the simulator is too old for SDK 54.

## 2026-12-27
- Type: Release hardening (Mon Espace closed testing / TestFlight readiness; not deployed)
- Description: Continued the 27 December mobile release-hardening work. Mon Espace now uses Expo SDK 54 / React Native 0.81.5 with committed Android API 36 and iOS native projects, SecureStore session persistence, invitation deep links for HTTPS `/invite`, restricted pending-deletion recovery, system photo selection, and verified payment-success loading. Production EAS uses remote auto-incremented build numbers, the SDK 54 Android image and Xcode 26.2. Association fingerprints and Apple App ID prefix remain external. Signing credentials were not regenerated. Maintenance stayed on. No production build, upload, migration or backend deploy.
- Impact: `apps/mobile-tenant` SDK/native/EAS/session/invitation/payment/i18n; tenant login, deletion, invitation and maintenance policy in web-manager; `docs/context/features-tenant.md`; `docs/testing/MOBILE_REVIEWER_ACCESS.md`. Hosted schema and production association files unchanged until an approved deploy.
- Tests: Mobile TypeScript, 7 mobile tests, Expo Doctor 17/18 (non-CNG native folders expected), `npx expo install --check`, web-manager TypeScript, desktop TypeScript, and targeted auth/invitation/maintenance/association tests passed. Local iOS simulator compile succeeded on Xcode 27.3. Unsigned Android release compile succeeded with target SDK 36; media/storage/overlay/microphone permissions were absent from the merged manifest. Physical-device Keychain, App Links and signed-binary checks remain.

## 2026-12-27
- Type: Deploy (reseller administration corrections and migration 0096)
- Description: Staff invitation acceptance now locks the pending invitation in a transaction, consumes it once, and grants access only after the invitation is marked accepted. Staff invitation links use the configured brand host for the reseller and environment, not request-host headers or the Haraka application URL. Customer detail returns a commercial identity only. Migration `0096` backfills the principal to the full commercial permission set and leaves existing non-principal administrators on the default commercial grant without settings or administrator management. After a read-only preflight and logical dump, `0096` was applied on `limhbsmlftgiaqxpoxkf`. Cross-reseller package updates now return 404. Maintenance stayed on. No staff or customer invitation was sent.
- Impact: `db/migrations/0096_reseller_administration.sql`; reseller staff invitation accept and invite URL; reseller customer detail API; reseller package isolation; `docs/context/roles-and-auth.md`. Hosted schema now includes reseller profile/branding/support columns, commercial list pricing, reseller-admin permissions and `reseller_admin_invitations`.
- Tests: `pnpm typecheck` and `pnpm build` passed. Targeted invite-url, invitation, console, IDOR and reseller-admin tests: 45 passed. data-access 66 passed. Local Orbit check as `reseller3@seed.demo` covered dashboard, Palmier commercial detail, commercial-only customer API fields, settings and staff-admin denial, package price persist and restore, invitations list, and denial of `/admin`. Sibling reseller settings stayed unchanged. `admin@seed.demo` switched between platform administration and Haraka Property. Vendor PITR is off and the vendor backup list was empty; the logical dump is `/Users/marcim/hhousing-backups/limhbsmlftgiaqxpoxkf-pre-0096-20261227.dump`. Orbit principal Gmail login was not available, so principal settings UI and Orbit dual-workspace switching were not exercised.

## 2026-12-26
- Type: Feature (reseller commercial administration workspace; not deployed)
- Description: Completed the white-label reseller console as a scoped commercial administration workspace. Navigation, dashboard, customer directory and detail, users, packages, subscriptions, invitations, reports, activity and settings reuse the existing reseller repositories, provisioning flows, brand presentation and platform audit log. Complimentary operating organizations are excluded from billable commercial statistics. Reseller administrators receive default-deny commercial permissions distinct from organization team functions. The designated principal remains protected. Staff invitation acceptance rejects suspended users. Commercial pricing is display-only and does not collect payments or write ledger rows. Migration `0096` was prepared and not applied. Runtime reads fall back when the new columns or staff-invitation table are absent. Maintenance stayed on. No deploy.
- Impact: web-manager `/reseller` and reseller APIs; reseller-admin invitation accept; domain reseller permission types; data-access brand/reseller repository; `db/migrations/0096_reseller_administration.sql`; `docs/context/roles-and-auth.md`. Hosted schema unchanged.
- Tests: `pnpm lint`, `pnpm typecheck` and `pnpm build` passed. Targeted reseller console, invitation, IDOR and permission tests passed. data-access 66 passed. domain 65 passed. `pnpm test`: 584 passed, 4 skipped, 3 pre-existing suite load failures and 2 pre-existing Messages 403s. Read-only local browser check on Orbit as `reseller3@seed.demo` covered dashboard, clients, Palmier commercial detail, users, packages, subscriptions, invitations, reports CSV, activity, settings and denial of `/admin`. Platform admin still reached `/admin` and was denied `/reseller`. Anonymous routes still rewrite to `/maintenance`. No invitation, package, subscription or settings mutation. Migration `0096` not applied.

## 2026-12-26
- Type: Fix (receipt reversal integrity)
- Description: Confirmed that payment reversal deletes `invoice_payment_applications` rows and clears invoice `paid_at`. Cancelled confirmed payments still keep amount, currency and paid date, but the derived receipt previously lost the invoice allocation and a manual payment without `charge_period` could miss quittance invalidation. Cancelled receipts now keep the period invoice as a cancelled allocation. Quittance matching uses the due-date month when `charge_period` is absent, shows a cancelled quittance only when reversed coverage could have settled the invoice, and falls back to the cancelled payment date. Historical FX snapshots still cannot be reconstructed after the application row is deleted. The three suite load failures were reproduced on parent commit `6ce0c03` and are unrelated to receipts. Maintenance stayed on.
- Impact: `apps/web-manager/src/lib/receipts/receipt-model.ts`, `apps/web-manager/src/lib/receipts/load-receipts.ts`, receipt tests. No migration. Ledger posting unchanged.
- Tests: `pnpm -C apps/web-manager exec vitest run src/lib/receipts/receipt-model.test.ts src/lib/receipts/load-receipts.test.ts src/lib/receipts/receipt-pdf.test.ts` (10 passed). `pnpm typecheck` passed. Parent-commit suite-load check reproduced the three `@/` alias failures.

## 2026-12-26
- Type: Feature (invoices and receipts separation; not deployed)
- Description: Renamed the former « Reçus » invoice workspace to « Factures » and added a dedicated « Reçus » section with payment receipts and rent quittances. Invoice issuance, allocation, outstanding balances, credits and cancellation stay on the existing invoice and ledger paths. Summary totals are grouped by currency, historical invoices remain listable, and remaining English invoice document labels are French. Payment receipts are derived from confirmed payments, including partial, guarantee and fee collections. Quittances appear when the rental period is fully settled. Cancelled confirmed payments keep an invalid receipt instead of a valid one. Receipt preview, PDF, print and resend never create financial entries. Confirmed payments reuse the existing paid-invoice notification, Resend and WhatsApp channels, with audit-log claims so a successful channel is not sent twice. Maintenance stayed on. Phase 7 was not started. No deploy.
- Impact: Invoice UI and document labels; receipt derivation, APIs and dashboard; payment mark-paid and PawaPay confirmation notifications; billing entitlements for `/dashboard/receipts` and `/api/receipts`; read-only invoice payment application readers. No migration.
- Tests: Targeted invoice, receipt, authorization and notification tests with mocked providers (16 passed), including partial payment, full settlement, FX snapshot, cancellation and duplicate-channel prevention. `pnpm lint`, `pnpm typecheck` and `pnpm build` passed. data-access 63 passed. `pnpm test`: 550 passed, 4 skipped, 3 pre-existing suite load failures (`emails/send`, `leases/[id]`, `tenants/[id]/invite`). Read-only local browser check covered Factures, historical invoices, French invoice labels, receipt tabs, search, cancelled filter, preview and PDF. No receipt was resent. No production write.

## 2026-12-24
- Type: Frontend (tenant profile Mon Espace invitation)
- Description: The tenant profile now keeps a permanent « Accès à Mon Espace » section with activation status, last invitation and expiry dates, and email/WhatsApp notification results from `tenant_invitations` and audit history, including lease-activation sends. Email-only and phone-only tenants with an active lease can be invited when a configured channel is available. Manual send and resend reuse a still-valid reconstructable activation link; a new invitation is issued only when the previous one expired or cannot be reused. Targeted retries keep the other channel’s previous result. Provider acceptance remains distinct from confirmed delivery. No invitation was sent during verification. Phase 7 was not started.
- Impact: `apps/web-manager/src/app/dashboard/tenants/[id]/page.tsx`, `apps/web-manager/src/app/dashboard/tenants/[id]/tenant-detail-client.tsx`, `apps/web-manager/src/components/tenant-mobile-access.tsx`, `apps/web-manager/src/lib/tenant-mobile-access.ts`, `apps/web-manager/src/lib/tenant-mobile-access-load.ts`, `apps/web-manager/src/api/tenants/tenant-invitations.ts`. Existing invite endpoint and retry path reused. No migration.
- Tests: `pnpm -C apps/web-manager exec vitest run src/api/tenants/tenant-invitations.test.ts src/lib/tenant-mobile-access.test.ts src/lib/notifications/move-in.test.ts` (19 passed). `pnpm -C apps/web-manager typecheck` passed. Read-only browser check on local tenant profiles covered a phone-only tenant and an activated tenant. No notification was sent.

## 2026-12-21
- Type: Frontend (mixed-use property creation wizard)
- Description: Mixed-use buildings on `/dashboard/properties/add` now configure residential and commercial groups separately in step 4. Each group has its own unit count, rent, currency, deposit, surface, and floor. Residential groups keep bedrooms, bathrooms, and equipment; commercial groups omit those fields. Creation writes independent `residential` and `retail` units using the existing Phase 5 use-class model. Floor is stored in the unit number because units have no floor column. Simple-property and residential multi-unit creation still use the shared template. Property creation still does not create invoices or ledger rows. Phase 7 was not started.
- Impact: `apps/web-manager/src/components/property-create-form.tsx`, `apps/web-manager/src/components/mixed-use-unit-groups-form.tsx`, `apps/web-manager/src/lib/mixed-use-unit-groups.ts`, `apps/web-manager/src/api/properties/create-property.ts`, `packages/api-contracts/src/properties/organization-property-unit.types.ts`, `packages/api-contracts/src/properties/organization-property-unit.validation.ts`. No migration.
- Tests: `pnpm -C apps/web-manager exec vitest run src/api/properties/create-property.test.ts src/lib/mixed-use-unit-groups.test.ts` (9 passed). `pnpm -C apps/web-manager typecheck` passed. Browser walkthrough on local `/dashboard/properties/add` covered mixed-use groups, confirmation totals by currency, simple-property, and residential multi-unit steps. No property was created against hosted data.

## 2026-12-21
- Type: Ops (Phase 6B UAT account alignment)
- Description: Updated the hosted UAT accounts in place without wiping the five-property portfolio. Haraka Property now has team functions and an ADMIN assignment for `admin@seed.demo`. Reused `pm2@seed.demo` as the Gestion maintenance manager. Existing principals, ordinary administrators, owners, tenants, and personal administrator credentials were preserved. Global maintenance stayed on. Phase 7 was not started.
- Impact: hosted memberships, team functions, maintenance bypass, `apps/web-manager/scripts/uat-reset/`, `docs/testing/ROLE_TEST_ACCOUNTS.md`, `docs/testing/role-test-accounts.json`.
- Tests: seed-demo password checks; targeted production destination probes for principals, team members, owners, tenants, ordinary admins, and the Haraka multi-workspace principal. Gmail reseller and isolation aliases were not re-logged because their personal passwords were left unchanged.

## 2026-12-21
- Type: Deploy (Phase 6B operator, principal, official organizations, workspaces)
- Description: Applied hosted migrations `0089`–`0093` on `limhbsmlftgiaqxpoxkf` after an unambiguous principal inventory and a logical pre-migration dump. Designated `admin@seed.demo` as Haraka principal and `marcilungambuyu+orbit-reseller@gmail.com` as Nhood reseller principal. The existing five-property UAT portfolio already reconciled after `0090`, so the replacement seed refused to duplicate. Finance navigation now requires `view_payments`, and SaaS “Payer maintenant” is hidden without `billingWritable`. Global maintenance stayed on. Phase 7 was not started.
- Impact: hosted schema through `0093`; official operating organizations; operator-only memberships; `docs/architecture/PHASE6B_MIGRATION_DEPLOYMENT_RUNBOOK.md`; production web-manager after this commit.
- Tests: targeted dashboard-access and finance-page tests; data-access 61; web-manager typecheck and build; post-migrate principal, official-org, ledger, and protection probes. Production deploy `ae07e71` completed. Targeted smoke passed for maintenance, seed-demo login destinations, workspace switch, finance nav, leasing invoice deny, landlord2 isolation, tenant mobile login, billing exclusions, forged cookies, verification deny, and principal deletion 409. Gmail alias destinations, Orbit reseller principal picker, owner2/Palmier owners, remaining tenants, and hide of “Payer maintenant” on an issued overdue SaaS invoice remain for manual acceptance. Maintenance stayed on.

## 2026-12-21
- Type: Architecture (Phase 6B remaining implementation gaps; not deployed)
- Description: Closed remaining Phase 6B gaps before migration approval. Account deletion refuses every organization principal and any platform or reseller administrator assignment, keeps Auth while tenant memberships or owner-portal access remain, and no longer contains an organization-wipe path. Mobile tenant resolution selects active tenant memberships explicitly, including dual-role identities. Migrations `0089`–`0093` stay unapplied. Isolated sequence check printed `PHASE6B_MIGRATION_CHECK_OK`. Coordinated runbook prepared. Maintenance stayed on. Phase 7 was not started. No hosted migrate, reseed, commit, or deploy.
- Impact: account deletion, tenant Auth finalize, mobile tenant session, authorization regression tests, `docs/architecture/PHASE6B_MIGRATION_DEPLOYMENT_RUNBOOK.md`, `docs/architecture/ROLE_OWNERSHIP_WORKSPACE_REFACTOR.md`, `docs/context/roles-and-auth.md`. Hosted schema and data unchanged.
- Tests: isolated migration verifier `PHASE6B_MIGRATION_CHECK_OK`. `pnpm lint`, `pnpm typecheck`, `pnpm test` (web-manager 505 passed, 4 skipped), `pnpm build` passed. data-access 61 passed; domain 63 passed; mobile-tenant and desktop typecheck passed. Backend PASS WITH NOTES; finance PASS WITH NOTES; mobile PASS WITH NOTES; security PASS WITH NOTES; QA CONDITIONAL GO for final approval, not deployment. Hosted inventory, migrate, reseed, and manual acceptance remain unexecuted.

## 2026-12-20
- Type: Architecture (role, ownership, official organizations, workspaces; not deployed)
- Description: Implemented the approved pre-Phase 7 refactor: unified `operator` memberships, persisted `principal_user_id`, official operating organizations, platform-controlled verification, complimentary reseller Core, workspace picker from two authorized workspaces, and workspace switching without logout. Authorization/security corrections from the audits were applied. Migrations `0089`–`0093` and the replacement UAT seed were prepared and not applied or executed. Maintenance stayed on. Phase 7 was not started. No commit or deploy.
- Impact: membership/principal/official-org/workspace architecture across domain, api-contracts, data-access, web-manager, mobile tenant types, desktop auth destinations, `docs/architecture/ROLE_OWNERSHIP_WORKSPACE_REFACTOR.md`, `docs/context/roles-and-auth.md`, UAT seed scripts. Hosted schema and data unchanged.
- Tests: `pnpm lint`, `pnpm typecheck`, `pnpm test` (web-manager 452 passed, 4 skipped), `pnpm build` passed. data-access 60 passed; domain 63 passed; mobile-tenant and desktop typecheck passed. Finance-auditor PASS WITH NOTES; security-auditor PASS WITH NOTES; QA CONDITIONAL GO for review, not deployment. Manual browser UAT blocked until approved migrate + seed. Lease-create posting remains a pre-existing non-atomic residual.

## 2026-12-20
- Type: Ops (UAT acceptance reset and deterministic reseed)
- Description: Executed the approved synthetic cleanup and replaced operational data with the French UAT dataset: Résidence Horizon, Villa Les Acacias, Résidence Palmier, Immeuble Émeraude, and Résidence Bellevue. Platform admins, reseller admins, brands, packages, catalogues, and the Nhood operating-org shell were preserved. Global maintenance stayed on. Ledger reconciliation matched the planned collected, receivable, deposit, and expense totals. Phase 7 was not started.
- Impact: live synthetic portfolio on `limhbsmlftgiaqxpoxkf`; `apps/web-manager/scripts/uat-reset/`; `docs/testing/UAT_ACCEPTANCE_RESET.md`; `docs/testing/ROLE_TEST_ACCOUNTS.md`; `docs/testing/role-test-accounts.json`; `project-updates.md`.
- Tests: dry-run inventory; cleanup rollback on the charge-template delete order; reseed reconciliation green; read-only ledger AR matched invoice remaining by org, lease, and currency; deposits isolated from rent settlement; C3 refund and snapshot present; E3 CDF receipt left unpaid with no fee charge; production maintenance rewrite; role API probes for landlord, owner, Palmier manager, accountant, leasing, tenant, and Nhood dual-hat operator. Sibling reseller login was not rechecked because that Gmail password was not available. Independent finance-auditor sessions could not run live SQL and returned FAIL for that access gap; the parent read-only queries above are the live evidence. Root lint/typecheck/test/build were not run because the change is scripts and docs.

## 2026-12-20
- Type: Docs (UAT reset plan, not executed)
- Description: Prepared a controlled cleanup and deterministic French reseeding plan for synthetic operational data. Read-only inventory found 19 organizations, 36 properties, 1,160 ledger rows, and 89 storage objects, with global maintenance still on. The plan preserves platform and reseller admins, brand/reseller/package configuration, catalogues, and the Nhood operating-org shell, and proposes five UAT properties. Reset was not executed. Phase 7 was not started.
- Impact: `docs/testing/UAT_ACCEPTANCE_RESET.md`; `project-updates.md`. Live data unchanged.
- Tests: read-only production inventory only. No wipe, seed, storage delete, or maintenance change.

## 2026-12-19
- Type: Smoke follow-up (Phase 6 reporting)
- Description: Rechecked production after the Phase 6 deploy with maintenance still on. Invoice `INV-2026-000002` remained issued and unpaid, payment `pay_1797687765997_iipb6iuo_wx7l` remained overdue, and manager 2026 statement totals were unchanged. Tenant `tenant1@seed.demo` was denied manager dashboard, reports, print, and export. The CDF mark-paid HTTP 500 was not retried and remains undiagnosed because production runtime logs were not available. Orbit demonstration seed was not run. Phase 7 was not started.
- Impact: `17-PHASE6_EVIDENCE.md`; `04-BACKLOG.md`; `project-updates.md`. Synthetic production leftovers unchanged.
- Tests: anonymous maintenance probes still rewrite Haraka and Orbit to `/maintenance`; report export APIs still return 503. Scenario 5 FX collection remains unverified.

## 2026-12-19
- Type: Deploy + smoke (Phase 6 reporting)
- Description: Deployed `33c87fa` so manager and owner reporting use posted ledger totals and historical reporting-currency conversion. Production smoke with maintenance still on confirmed grouped USD/CDF figures, converted consolidated totals, owner1 Villa Palmira scope, print/CSV branding, and fail-closed conversion before a covering rate. A synthetic USD/CDF rate, invoice `INV-2026-000002`, and unpaid CDF payment were created for Scenario 5. Marking that CDF receipt paid returned HTTP 500 twice and rolled back, so the FX settlement snapshot is still unverified. Orbit demonstration seed was not run. Phase 7 was not started.
- Impact: production web-manager reporting; `17-PHASE6_EVIDENCE.md`; `04-BACKLOG.md`; `README.md`. Left in production: rate `er_e33728c9b35141129f6077951d67cf5e`, invoice `INV-2026-000002`, unpaid payment `pay_1797687765997_iipb6iuo_wx7l`.
- Tests: pre-deploy domain 63, data-access 57, lint, typecheck, and build passed; web-manager 430 passed, 9 failed, 4 skipped (pre-existing). Post-deploy anonymous maintenance probes and landlord/owner statement reconcile recorded in the evidence file. Scenario 5 FX collection did not pass.

## 2026-12-19
- Type: Feature (Phase 6 reporting, conversion gated, not deployed)
- Description: Implemented approved NHO-54 ledger-primary financial reporting. Manager reports, owner portal, print, and CSV share posted-ledger statement totals. USD/CDF stay grouped. Reporting currency converts consolidated totals with historical rates and fails closed when a rate is missing. Owner dashboard charts convert posted rows at paid date. Print routes gained finances/`VIEW_PAYMENTS`/entitlement checks and the maintenance matcher. No migration was required. Maintenance stayed on. Orbit demonstration seed was not run. Phase 7 was not started.
- Impact: domain statement and reporting-currency conversion; data-access as-of AR/deposit readers, `loadFinancialStatement`, and statement conversion; web-manager reports, owner portal, CSV/print, dashboard default currency, client-detail KPIs; `17-PHASE6_EVIDENCE.md`; `04-BACKLOG.md`. No deploy in this entry.
- Tests: domain 63 passed; data-access 57 passed; lint and typecheck passed; web-manager 430 passed, 9 failed, 4 skipped (pre-existing grace-days and `cookies()` failures); build completed. Finance-auditor PASS WITH NOTES; security-auditor PASS WITH NOTES; QA CONDITIONAL GO. Local print routes rewrote to `/maintenance`; report export APIs returned 503.

## 2026-12-19
- Type: Feature (Phase 6 reporting, not deployed)
- Description: Implemented approved NHO-54 ledger-primary financial reporting. Manager reports, owner portal, print, and CSV now share posted-ledger statement totals: collected income, expenses, performance net, opening/closing receivables, and deposit liabilities. USD/CDF stay grouped, reporting currency is a label, and collected detail shows historical settlement FX. Print routes gained finances/`VIEW_PAYMENTS`/entitlement checks and the maintenance matcher. No migration was required. Maintenance stayed on. Orbit demonstration seed was not run. Phase 7 was not started.
- Impact: domain statement math; data-access as-of AR/deposit readers and `loadFinancialStatement`; web-manager reports, owner portal, CSV/print, dashboard default currency, client-detail KPIs; `17-PHASE6_EVIDENCE.md`; `04-BACKLOG.md`. No deploy.
- Tests: domain 59 passed; data-access 55 passed; lint and typecheck passed; web-manager 430 passed, 9 failed, 4 skipped (pre-existing grace-days and `cookies()` failures); build completed. Finance-auditor PASS WITH NOTES; security-auditor PASS WITH NOTES; QA CONDITIONAL GO. Local print routes rewrote to `/maintenance`; report export APIs returned 503.

## 2026-12-19
- Type: Docs (Phase 6 audit, not implemented)
- Description: Completed a read-only audit of NHO-54 and owner/manager financial reporting. Documented implemented, partial, missing, and defective paths; proposed a ledger-primary statement architecture; recorded finance-auditor PASS WITH NOTES; and wrote an approval-gated Phase 6 plan. Phase 4, 4B, and 5 acceptance items stay open and unverified. No code, migration, seed, or deploy.
- Impact: `docs/partenership/nhood-orbit/16-PHASE6_AUDIT.md`; NHO-54 status note in `04-BACKLOG.md`. Maintenance mode left on. Orbit demonstration seed not run. Phase 7 not started.
- Tests: `owner-portfolio-view.test.ts` 1 failed, 1 passed (stale paid-total expectation). No other suites run for this read-only audit.

## 2026-12-19
- Type: Fix + Deploy (Phase 5 smoke)
- Description: Deployed `e15977c` so opening receivables with a null charge period settle by due-date month, deposits stay liabilities, finance writes force a read-write transaction, synthetic document URLs are withheld in the portability manifest, and a validated mobile Bearer bypass user can pass maintenance only on `/api/mobile`. Repeated the failed production smoke with maintenance still on. The Orbit demonstration seed was not run. Phase 6 was not started.
- Impact: payment collection, CSV invoice keys, portability export, task-list errors, mobile maintenance gate, `0088` recorded in git; `15-PHASE5_EVIDENCE.md`; `14-PHASE5_AUDIT.md`; `04-BACKLOG.md`. Collection, export, Haraka tasks, and mobile bypass passed. `reseller3` messaging stayed 403. Authorized Orbit operator messaging was not signed in. Database password rotation remains a dashboard step.
- Tests: focused vitest including isolated Phase 5 database 28 passed; data-access 51 passed; lint, typecheck, and build passed. Full web-manager suite 423 passed, 10 failed, 4 skipped. The 10 failures are the documented pre-existing ones.

## 2026-12-19
- Type: Security (maintenance bypass) + Deploy evidence
- Description: Applied `0088` on project `limhbsmlftgiaqxpoxkf` so an authenticated user can read their own maintenance-bypass row, while authenticated insert, update, and delete stay denied. Repeated the Phase 5 operator smoke with maintenance still on. The Orbit demonstration seed was not run. Phase 6 was not started.
- Impact: `maintenance_bypass_users` policies; `15-PHASE5_EVIDENCE.md`; `14-PHASE5_AUDIT.md`; `04-BACKLOG.md`. Haraka landlord access, mixed-use create, CSV import, messaging, calendar, manual task create, and maintenance photo resolution passed. Opening-balance collection, portability export, and Haraka `GET /api/tasks` did not pass. Database password rotation remains a dashboard step.
- Tests: isolated script printed `BYPASS_POLICY_OK`. Production RLS checks showed select-own and denied authenticated writes. Full web-manager lint, typecheck, test, and build were not re-run for this policy-only migration.

## 2026-12-18
- Type: Deploy (Phase 5 app)
- Description: Pushed `859ec31` to `main`. Vercel reported the deployment complete. Anonymous Haraka and Orbit hosts still show maintenance. A platform admin reached `/admin` and the global maintenance flag stayed on. Operator smoke could not pass the gate because the maintenance-bypass select policy is blocked by a restrictive `FOR ALL` policy.
- Impact: Phase 5 app is live. Import, export, tasks, and messages respond to a platform admin with 403 rather than the maintenance 503. Operator acceptance under maintenance mode still needs the bypass policy corrected. Database password rotation remains a dashboard step.
- Tests: production integrity counts unchanged. No Orbit demonstration seed.

## 2026-12-18
- Type: Deploy (Phase 5 schema applied)
- Description: Applied `0085`, `0086`, and `0087` on Supabase project `limhbsmlftgiaqxpoxkf` after confirming the project ref from the pooler user and the public URL. Financial counts and the ledger sum were unchanged. Maintenance stayed on. The Orbit demonstration seed was not run.
- Impact: production `use_class` columns, import tables, and maintenance-photo organization-prefix policies. Evidence `15-PHASE5_EVIDENCE.md`. Data dump restored locally to 19 organizations and 1,157 ledger entries before the apply. Database password rotation is still a manual dashboard step.
- Tests: post-apply integrity query matched the pre-apply counts. Isolated storage policy script had already printed `STORAGE_POLICY_OK`.

## 2026-12-18
- Type: Security (Phase 5 pre-deploy checks, not applied)
- Description: Photo ownership comparison now uses one canonical object key, so a path, a percent-encoded path, a storage reference, and a signed URL of the same object contest. `0087` also lets the uploading member read `{organizationId}/maintenance/{userId}/...`. Isolated storage checks passed. Production has no maintenance photo references, so nothing already stored becomes inaccessible.
- Impact: web-manager export and `0087` select policy; `14-PHASE5_AUDIT.md`. Schema dump `/tmp/hhousing-phase5-pre-0085-schema.sql` taken first. Production migrations were not applied. Maintenance mode left on. Phase 6 not started. The Orbit demonstration seed was not run.
- Tests: portability and storage-path vitest 14 passed; web-manager typecheck clean. Isolated `0087` policy script printed `STORAGE_POLICY_OK`. Read-only production count: 19 organizations, 1157 ledger entries, 0 maintenance requests, 0 photo objects.

## 2026-12-18
- Type: Security + Finance (Phase 5 hardening, not deployed)
- Description: Closed the cross-organization photo export. A photo is included only when the decoded key is `{organizationId}/maintenance/...` and that raw string is not stored by another organization. User-prefix keys are withheld. Landlord account deletion now returns HTTP 409 before any organization or finance delete. Tenant grace deletion is unchanged. The permanent deletion plan is documented and not implemented.
- Impact: web-manager export, maintenance photo scope, signed URLs, and profile delete; mobile upload path `{organizationId}/maintenance/{userId}/...`; `0087` prepared and not applied; `14-PHASE5_AUDIT.md`; `04-BACKLOG.md`; deletion runbook. `0085` and `0086` were applied only on a disposable local Postgres and verified there, including two demo-seed runs. No production migrate, seed, or deploy. Maintenance mode left on. Phase 6 not started. Phase 4/4B acceptance still open. New uploads fail storage policy until `0087` is applied. Legacy `{userId}/...` photos are no longer signed.
- Tests: web-manager lint and typecheck clean; mobile-tenant typecheck clean; web-manager vitest 412 passed, 10 failed, 3 skipped; data-access vitest 51 passed; `next build` completed with network and did not log the sitemap DNS error. The 10 failures match pre-Phase 5 commit `1390002` (owner paid total, tenant grace days, `cookies()` outside request scope). Isolated import/export tests passed when `PHASE5_ISOLATED_DATABASE_URL` pointed at the disposable cluster; they skip otherwise.

## 2026-12-16
- Type: Feature (Phase 5 code, not applied)
- Description: Phase 5 Core operational workflows in code only. Use class on properties and units, editable after create. CSV import with collectible opening invoices and deposit liabilities, one transaction, replay protection. Portability ZIP of operational and financial records plus attachments, with caps and portfolio scope. Operator tasks and messaging re-enabled; tenant mobile inbox stays deferred. Maintenance resolve covered by test; module gaps documented. Landlord deletion reviewed and left unchanged. Demo seed procedure is dry-run only.
- Impact: `0085` and `0086` prepared, not applied; domain/data-access/web-manager use class, import, export, deferred flags; `04-BACKLOG.md`; `14-PHASE5_AUDIT.md`; seed runbook. No production seed or deploy. Maintenance mode left on. Phase 6 not started. Phase 4/4B manual acceptance still open.
- Tests: web-manager lint clean; focused Phase 5 vitest 27 passed; data-access vitest 51 passed; web-manager build completed. Full web-manager suite in the same session: 404 passed, 10 failed in files this change does not edit (owner portfolio paid total, tenant grace days, `cookies()` outside request scope on members and property-client routes). Import and export were not run against a database.

## 2026-12-16
- Type: Security + Ops (Phase 4B post-review hardenings)
- Description: Closed security/QA residuals before Phase 4B acceptance: invitation create/validate/accept enforce registration mode; invite-only signup requires validated `/activate?token=`; `grantResellerAdmin` attaches operating-org membership for `/dashboard/team`; `initialCommercialSubscriptionStatus` separates commercial package grant from payment; revoked exposed manual invite and issued a fresh one. Maintenance left on; Phase 5 not started.
- Impact: registration-policy, invite-signup, reseller-invitations, brand-reseller repo, domain subscription helper, signup/middleware/account-type, `13-PHASE4B_EVIDENCE.md`, ADR 4B-5.
- Tests: domain 7; data-access brands 6; web-manager focused 35; typecheck clean.

## 2026-12-16
- Type: Feature + Ops (Phase 4B migrate + deploy)
- Description: Independent security + QA **CONDITIONAL GO** (no blockers). Remediations: default-package fail-closed; invite email required; signup/`next` activate path; account-type skip create-account; operating-org membership seed; maintenance allowlist for reg + activate; middleware honors activate `next`. Applied `0084` (Nhood `both`, sibling `invitation_only`, operating org + 2 dual-hat memberships; Haraka 15 orgs still `reseller_id` null; ledger 1157 unchanged). Deployed `af4f379` (+ evidence `b0acba2`). Attributed `orbit-demo.harakaproperty.com`. Production smoke 1–8 pass. Maintenance remains **enabled**. Phase 5 not started — awaiting Marc manual acceptance.
- Impact: `0084` live; Phase 4B app revision; `13-PHASE4B_EVIDENCE.md`; apply script `apply-phase4b-migration.mjs`.
- Tests: focused web-manager vitest 31; data-access brands 6; typecheck clean; post-apply `PHASE4B_MIGRATE_OK`; prod smoke documented in evidence.

## 2026-12-16
- Type: Feature + Docs (Phase 4B close-out code)
- Description: Phase 4B reseller onboarding/autonomy **code complete** pending Marc migrate/deploy. Prepared `0084_phase4b_reseller_onboarding.sql` (attribution, registration_mode, invitations, org_kind, Nhood operating org seed). Public Orbit create-account when policy allows; reseller invitations + `/activate`; workspace switcher; NHO-43 hub R12/R13. Backlog NHO-70–76; ADR Part 4; evidence `13-PHASE4B_EVIDENCE.md`. **0084 not applied; no Phase 4B deploy; Phase 5 not started.**
- Impact: `db/migrations/0084*`; domain/data-access/web-manager Phase 4B surfaces; `04-BACKLOG.md`; `07-ARCHITECTURAL_DECISIONS.md`; `13-PHASE4B_EVIDENCE.md`.
- Tests: web-manager focused Phase 4B + NHO-43 hub 28 passed; typecheck clean.

## 2026-12-16
- Type: Feature (Phase 4B web-manager)
- Description: Reseller customer invitation APIs (`/api/reseller/invitations`, public validate/accept), `/reseller/invitations` + `/activate` UI, Resend invite email, maintenance allowlist entries. Dual-hat workspace switcher (`hh_workspace_mode`, `/api/auth/workspace`, session + middleware). No migration apply/deploy.
- Impact: `apps/web-manager` reseller + auth routes, workspace libs, middleware, maintenance policy, login `next` return; minor `packages/data-access` orgKind typecast; test fixture updates.
- Tests: focused vitest 22 passed (`reseller-invitations`, `registration-policy`, `create-account`, `maintenance-policy`, `email-brand`); web-manager typecheck clean.

## 2026-12-16
- Type: Feature (Phase 4B data-access)
- Description: Phase 4B repository layer for reseller onboarding (no migration apply). Extended brand/reseller/org/package mappers for `primary_reseller_id`, host `reseller_id`, `is_default`, `org_kind`, and `customer_registration_mode`. Added attribution resolution, default package lookup, customer invitation CRUD/accept (transactional, invite-sourced provisioning row), and public reseller org creation. Organization property-unit repo selects/maps `org_kind`. Exported `OrganizationKind` from domain.
- Impact: `packages/data-access` brand-reseller + organization-property-unit repos and types; `packages/domain` index; web-manager reseller test mocks only.
- Tests: `pnpm -C packages/data-access exec vitest run src/brands/` 6 passed; `pnpm -C packages/domain exec vitest run src/brands/` 5 passed.

## 2026-12-16
- Type: Feature + Ops
- Description: Role-test maintenance bypass without RBAC elevation. Applied `0083_maintenance_bypass_users` (SELECT-own RLS). Middleware bypasses maintenance for platform_admins OR allowlisted users only. Filled login gaps on existing seed orgs (admin2, landlord2/3 reattached, owner3, reseller3) — no portfolio reseed, no customer orgs. Synced 15 bypass rows from `docs/testing/role-test-accounts.json`. Guide: `docs/testing/ROLE_TEST_ACCOUNTS.md`. Deployed `dcc223b`.
- Impact: `0083`; middleware; sync/apply scripts; testing docs. Orbit portfolio roles still not seeded.
- Tests: maintenance-policy vitest 6 passed (incl. shouldBypassMaintenanceGate).

## 2026-12-16
- Type: UI + Deploy
- Description: Public `/maintenance` page redesigned in French around the renovation illustration and the requested copy (headline, paint-and-repairs line, chantier promise, contact line). Kept admin login, retry, and support mailto. Haraka Property is spoken as Haraka; other brands keep their display name. A custom operator message still appears when it differs from the generic default. API 503 body is unchanged. Support chat is hidden on the maintenance screen, including middleware rewrites. Pushed to `main` for Vercel production.
- Impact: `apps/web-manager` maintenance page, layout, middleware, Tawk widget; `public/brand/maintenance-renovation.png`.
- Tests: web-manager typecheck clean. Browser check of `/maintenance` and the rewritten home URL (desktop and phone): French copy, illustration, mailto, admin login, retry. Support chat stays off this screen and still loads on `/login`.

## 2026-12-16
- Type: Deploy
- Description: Committed and deployed platform maintenance mode app code to `main` (schema `0082` already live). Platform admins can toggle global/per-brand maintenance via `/admin/maintenance`; middleware serves `/maintenance` and API 503 while allowing auth/admin/webhooks/internal/mobile-auth.
- Impact: web-manager middleware + admin UI/API; domain/data-access maintenance settings; migration file tracked in repo.
- Tests: prior focused maintenance-policy + admin handlers green; deploy via origin/main → Vercel.

## 2026-12-15
- Type: Deploy (schema)
- Description: Applied migration `0082_platform_maintenance_mode.sql` on production Supabase. Verified `platform_runtime_settings` singleton (global off), `brands.maintenance_enabled` false for Haraka + Orbit, and public views `public_maintenance_global` / `public_brand_maintenance` (7 host rows). App deploy of maintenance UI/middleware still pending if not yet on `main`.
- Impact: runtime toggles available once web-manager build with maintenance code is live; no brands put into maintenance by this apply.
- Tests: post-apply SQL verification PASS.

## 2026-12-15
- Type: Feature
- Description: Configurable platform maintenance mode (global + per-brand) for Phase 4B readiness. Prepared migration `0082_platform_maintenance_mode.sql` (`platform_runtime_settings` + `brands.maintenance_*` + public Edge-readable views). Platform admin UI `/admin/maintenance` + `GET/PATCH /api/admin/maintenance` with audit keys. Middleware enforces brand/global maintenance with platform-admin bypass; APIs return HTTP 503; auth/admin/webhooks/internal/mobile-auth remain reachable. French brand-aware `/maintenance` page. **Migration not applied; no deploy.**
- Impact: `db/migrations/0082_*`; `packages/domain` maintenance types; `packages/data-access` maintenance repo; `apps/web-manager` middleware matcher `/api/:path*`, admin nav, maintenance page/panel/policy.
- Tests: web-manager typecheck clean; vitest maintenance-policy + admin maintenance handlers + org-idor + reseller-idor (20 focused) passed.

## 2026-12-14
- Type: Feature + Deploy
- Description: Phase 4 operational readiness GO → applied migrations `0080`/`0081` on production; integrity PASS (15 Haraka-direct orgs, 43 memberships, 1157 ledger entries, 16 SaaS invoices, documents Storage writes membership-scoped, no documents authenticated SELECT). Host allowlist seeds Haraka www/apex (+ apex→www). Deploying Phase 4 app via `main`. NHO-12 remains Partial (Orbit Tawk IDs + scenario 9 not verified). Scenario 7 live evidence pending reseller admin + Orbit host. External config still required: Tawk Orbit IDs, Resend domain/from for Orbit, custom domain + Supabase Auth callbacks + `brand_hosts`. NHO-2 Partial; WhatsApp deferred; Phase 5 not started.
- Impact: prod schema brands/resellers/packages + documents RLS; web-manager brand/reseller/entitlements; `12-PHASE4_EVIDENCE.md`; `04-BACKLOG.md` Phase 4 statuses.
- Tests: focused reseller-idor/org-idor/document-file/resolve-brand 23 passed; prior typecheck/build green.

## 2026-12-14
- Type: Fix + Feature
- Description: NHO-14 entitlement coverage gap closed (app code only; migrations **not** applied). Core operator routes that previously used only `requireOperatorSession` now call `rejectIfApiPathModuleNotEntitled` (pathname from `request.url`) after session. Covers payments/expenses/invoices/documents/maintenance/prestataires/units/leases/properties/tenants/applications/messages/[id]/owners/owner-clients/exchange-rates/move-outs/emails (+ existing tasks/calendar). Haraka SaaS `/api/billing/*` left ungated by Core modules. Dashboard nav soft-hides disabled modules; SaaS billing link stays visible. Evidence: NHO-14 module deny on Core API prefixes; NHO-12 still Partial.
- Impact: `apps/web-manager` Core `app/api/**` routes, permissions map notes, sidebar + dashboard layout, `12-PHASE4_EVIDENCE.md`.
- Tests: payments route FEATURE_DISABLED vitest; entitlements + nav helper; permissions unit tests pass `entitlementDeps: null`.

## 2026-12-14
- Type: Feature
- Description: Phase 4 NHO-13/14 reseller administration APIs + entitlement enforcement (app code only; migrations **not** applied). Reseller `/api/reseller/*` (me, customers/usage, packages+entitlements, provisioning requests, subscription status) scoped by session.resellerId with brand-host match and cross-reseller 404. Platform `GET/POST` provisioning list/fulfill + optional `POST /api/admin/reseller-admins` with `platform_audit_logs`. NHO-14 Core module coverage matrix + `assertOrganizationModuleEntitled` (Haraka-direct allow-all; past_due soft; suspended denies); wired via `requirePermission` permission→module map and tasks/messages/calendar/reports route gates. Minimal FR `/reseller` UI (customers, packages, provisioning); Tawk hidden on `/reseller`. Repo extended: createPackage, updatePackageEntitlements, listProvisioningRequests, grantResellerAdmin, getOrganizationById.
- Impact: `packages/data-access` brands repo; `apps/web-manager` entitlements lib, reseller/admin APIs+UI, permissions gate, middleware `/reseller`; `docs/partenership/nhood-orbit/12-ENTITLEMENT_MATRIX.md`.
- Tests: web-manager entitlement + reseller isolation/auth/fulfill + permissions.entitlements; data-access brand-reseller still green; web-manager typecheck clean. Migrations 0080/0081 still **not** applied; no deploy.

## 2026-12-14
- Type: Feature
- Description: Phase 4 NHO-11/12 white-label surfaces (app code only; migrations **not** applied). Resend emails use brand displayName/from-name (org.brandId → getBrandById or caller tokens); org logo header kept. Team/owner invite copy + PlatformLogoLink via BrandProvider. Login hides self-serve signup on non-Haraka; /signup blocked with support mailto. Finance print shows org identity + brand primary accent. Invoice document/email accent from org brand primaryColor. Owner-portal logo/sidebar brand-aware. Tawk: non-Haraka without DB IDs does not fall back to Haraka (ops sets brands.tawk_*). Privacy/terms/suppression use brand.supportEmail; marketing landing stays Haraka-only. Draft evidence `12-PHASE4_EVIDENCE.md` scenario 9 stub.
- Impact: `apps/web-manager` email/invite/login/signup/print/invoice/owner-portal/legal/tawk; `docs/partenership/nhood-orbit/12-PHASE4_EVIDENCE.md`.
- Tests: email-brand 5; invoice-document.brand 2; resolve-request-brand 9 (16 focused).

## 2026-12-14
- Type: Fix
- Description: Phase 4 operational readiness — fixed production build failure. Client `sidebar` imported `isDashboardNavHrefEntitled` from a module that pulled `@hhousing/data-access`/`pg` into the browser bundle. Moved nav helper to client-safe `core-module-coverage.ts`. `pnpm build` green. Preflight DB (read-only): 15 orgs / 43 memberships / 1157 ledger / 16 SaaS invoices; brands tables absent; documents still on 0067 prefix policies.
- Impact: `core-module-coverage.ts`, `organization-enabled-modules.ts`, `sidebar.tsx`; `apply-phase4-brand-migrations.mjs` prepared.
- Tests: entitlement nav tests; typecheck clean; build OK.

## 2026-12-14
- Type: Security
- Description: Phase 4 security-review follow-ups (no migrate/deploy). Reseller orgs without subscription row fail closed in session/select-org (no Haraka-null allow). `0080` reseller_admins policy = SELECT own active row for middleware (removed restrictive deny-all). Fulfill uses `FOR UPDATE` + rejects idempotent retry with wrong adminUserId. Unknown/inactive host chrome uses neutral presentation (not Haraka). NHO-14 Core path entitlement gates already from prior slice.
- Impact: `select-brand-membership.ts`, `select-organization`, `0080`, fulfill repo, brand presentation, provisioning error map, evidence note.
- Tests: select-brand-membership missing-subscription case; focused brand/reseller suites.

## 2026-12-14
- Type: Feature + Test
- Description: Phase 4 NHO-43 reseller isolation hub (`reseller-idor.test.ts`) + evidence draft expansion (`12-PHASE4_EVIDENCE.md`). Covers reseller≠platform_admin, cross-reseller 404, brand spoof, package mismatch, fulfill gate, subscription transition rules. NHO-15 commercial usage already on `/reseller` (counts/packages/status; no ledger). Independent security/QA reviews requested before complete declaration.
- Impact: `apps/web-manager/src/api/security/reseller-idor.test.ts`; `12-PHASE4_EVIDENCE.md`.
- Tests: reseller-idor 9; reseller-admin 10; entitlements 5 passed.

## 2026-12-14
- Type: Feature + Security
- Description: Phase 4 foundation migrations prepared (not applied) + documents path defense. `0080_brands_resellers_packages.sql` (brands/hosts/resellers/packages/subscriptions/provisioning, org brand_id/reseller_id, integrity triggers, synthetic Orbit/Nhood seed, deny-client RLS). `0081_documents_storage_org_scoped_writes.sql` scopes documents Storage authenticated writes to `user_org_ids()` (closes 0067 cross-org Storage write gap). BFF `resolveOperatorDocumentFile` now asserts object path org prefix before signing.
- Impact: `db/migrations/0080*`, `0081*`; `document-file.ts` path assert. **Marc must separately approve apply.** No prod deploy.
- Tests: document-file + org-idor focused (poisoned path 404).

## 2026-12-14
- Type: Feature
- Description: Phase 4 web-manager brand resolution + session org cookie + white-label plumbing (app code only; migrations **not** applied). Strict host allowlisting via brand_hosts (x-forwarded-host/host); unknown hosts never fall back to Haraka; 0080 missing → repository_unavailable. Session filters memberships by request brand, rejects forged `hh_selected_organization_id`, gates reseller subscriptions (active/past_due only). ResellerAdminAuthSession + requireResellerAdminSession. create-account blocked on non-Haraka hosts (`RESELLER_HOST_SELF_SERVE_DISABLED`). Soft past_due banner; SaaS overdue banner hidden for reseller orgs. BrandProvider feeds PlatformLogoLink/Tawk; support/legal use brand.supportEmail/displayName. Org switcher + POST /api/auth/select-organization. getBrandHostByHostname added to BrandResellerRepository.
- Impact: `apps/web-manager` brand/session/UI; `packages/api-contracts` ResellerAdminAuthSession; `packages/data-access` getBrandHostByHostname; `.env.example` brand_hosts notes.
- Tests: focused web-manager brand/membership/create-account/reseller-admin; data-access getBrandHostByHostname.

## 2026-12-14
- Type: Feature
- Description: Phase 4 brand/reseller data-access + domain exports (app code only). Domain exports brand types, CORE_MODULE_KEYS helpers, subscriptionAllowsOperatorAccess, canTransitionSubscriptionStatus. New BrandResellerRepository: hostname/id brand lookup, reseller admin check, packages/entitlements, provisioning create (idempotent) + transactional fulfill (org brand_id/reseller_id, membership, active subscription), subscription status transitions, commercial usage aggregates (no money). Platform SaaS billing excludes reseller_id IS NOT NULL orgs from usage/generate/list overdue/createInvoice. Org mappers include brand_id/reseller_id. Migrations 0080/0081 still **not** applied; no deploy.
- Impact: `packages/domain` brand exports; `packages/data-access` brands repo + platform-billing exclusion + org mappers.
- Tests: domain 54; data-access 50 (brand-reseller + SaaS exclusion).

## 2026-12-14
- Type: Feature + Deploy
- Description: Phase 3 operational readiness + controlled deploy. Pre-checks: WAL OK; legacy period invoice link exact match 1/1 (0 mismatches); money backfill dry-run PASS (0 ledger rewrites); concurrent issue/create/recurring AR guarded by skip-charge + `invchg` advisory locks; FX reverse retains applications and uses `converted_amount`; issue posts per-line ledger categories (deposit excluded from AR). Applied `0073`–`0079`; metadata-linked 1 legacy invoice; 0079 set allocation_status on 897 payments. No Phase 4; NHO-2 Partial / WhatsApp deferred.
- Impact: prod schema Phase 3; domain/data-access/web-manager invoice/FX/amend/aging/method; `11-PHASE3_EVIDENCE.md`; backlog Done.
- Tests: domain 49; data-access 40; focused web-manager 18; typecheck clean; dry-run PASS.

## 2026-12-14
- Type: Fix + Docs
- Description: Finance-auditor Phase 3 PASS WITH NOTES follow-up. `reversePaymentApplicationOnClient` no longer claws lease credit for unmatched/`unapplied` receipts when 0079 `allocation_status` is present (still claws for formerly applied payments after void unwind). Recorded auditor verdicts + residual SoT notes in `11-PHASE3_EVIDENCE.md`.
- Impact: `postgres-invoice.repository.ts` reverse path; evidence doc.
- Tests: data-access reverse unapplied/fully_applied cases.

## 2026-12-14
- Type: Feature + Docs
- Description: Phase 3 close-out. Wired NHO-30 skip-charge on payment create + generate-recurring (`hasIssuedInvoiceForPeriodOnClient` → `skipChargeBecauseIssuedInvoice`) so issued-period AR is not double-posted from ops payment create. Evidence `11-PHASE3_EVIDENCE.md`; backlog NHO-30–36 marked Done (code; schema pending). Migrations `0073`–`0079` still **not** applied; no prod deploy; no Phase 4. NHO-2 Partial / WhatsApp deferred unchanged.
- Impact: `finance-write-transaction.ts`; `hasIssuedInvoiceForPeriodOnClient` export; `11-PHASE3_EVIDENCE.md`; `04-BACKLOG.md`; nhood-orbit README.
- Tests: domain 46; data-access 38; focused web-manager post-payment-ledger + generate-recurring 18; web-manager typecheck clean.

## 2026-12-14
- Type: Feature
- Description: NHO-33 historical FX (app code only). Domain `packages/domain/src/fx/` — scaled decimal math (no JS float), `convert`/`roundMoney`/`selectDefaultRate`, inverted-rate prevention. Org append-only rate book repo + API (`GET/POST /api/exchange-rates`, RECORD_PAYMENT). Extended NHO-31 allocate: cross-currency requires rateId or default (latest effective_date ≤ paid_date); converts; stores 0074 snapshot; lease credit/apply in invoice currency; returns `fx` settlement. Mark-paid accepts `exchangeRateId`; posts `tenant_payment` in invoice currency for converted amount when FX matched. v1 skips fx_gain/loss posts (ordinary conversion ≠ gain/loss; WOULD-fire documented when settlement disagrees with carrying conversion). Minimal UI: rate book on org settings; mark-paid rate select when payment≠lease currency. Invoice document/detail show original/rate/converted. **Depends on prepared 0074–0076 (+ prior Phase 3) — Marc must apply before prod deploy.** No migration apply/deploy. No Phase 4.
- Impact: `packages/domain/src/fx/*`; `packages/data-access` exchange-rate + allocate; `packages/api-contracts` FX + mark-paid; `apps/web-manager` exchange-rates API/UI, mark-paid FX, invoice document.
- Tests: domain FX 15 (suite 46); data-access FX allocate + exchange-rate (+ suite 38); web-manager FX ledger override focused; web-manager typecheck clean.

## 2026-12-14
- Type: Feature
- Description: NHO-34/35/36 Phase 3 ops finance (app code only; migrations 0077/0078 prepared NOT applied). **NHO-34:** `amendLeaseEconomics` inserts `lease_economic_terms`; documented policy sets `leases.monthly_rent_amount` to latest term by `effective_date` (history in terms; no rewrite of past invoices/payments/ledger). `issueInvoice` resolves rent via `resolveMonthlyRentForPeriod` (latest term ≤ period start). Amend returns 503 if 0077 missing. **NHO-35:** cron `GET/POST /api/internal/payments/update-overdue` (CRON_SECRET, daily vercel.json); invoice arrears aging buckets 0–30/31–60/61–90/90+ via `GET /api/invoices/arrears-aging`; page-load overdue flip kept as backup. **NHO-36:** optional `paymentMethod` on Payment + create/mark-paid (0078 probe; 503 when method set without column); light payment UI + invoice-document label. No Phase 4; no migration apply/deploy.
- Impact: `packages/domain` rent resolve + aging; `packages/data-access` lease economic terms + payment_method + open invoice arrears; `packages/api-contracts` amend/aging/paymentMethod; `apps/web-manager` amend-economics route, update-overdue cron, arrears-aging API, payment panel, vercel.json.
- Tests: domain 46; data-access 35; focused web-manager 29 (amend/aging/invoice/payment-method/update-overdue); web-manager typecheck clean.

## 2026-12-14
- Type: Feature
- Description: NHO-31 matched/unmatched receipt allocation (app code only). Killed lazy invent-invoice (`total_amount = payment.amount`). `allocatePaymentToInvoice` / `syncInvoiceForPaidPayment` allocate to issued invoice (or explicit `invoiceId`); partial leaves remainder; duplicate application no-ops; unmatched returns `{ unmatched: true, reason: INVOICE_NOT_ISSUED|CURRENCY_MISMATCH }` and sets `allocation_status=unapplied` when 0079 present. Mark-paid + PawaPay notify only on matched. Same-currency only (FX → NHO-33). **Depends on prepared 0073–0079 — Marc must apply before prod deploy.** No migration apply/deploy.
- Impact: `packages/data-access/src/invoices/*`; `apps/web-manager` markPaymentPaid + complete-pawapay-deposit.
- Tests: data-access allocate (issued/partial/duplicate/unmatched/currency); focused web-manager invoice/payment route mocks updated.

## 2026-12-14
- Type: Feature
- Description: NHO-32 invoice-path remainder (reuse Phase 2 expense/payment void helpers). `voidInvoice` unwinds `invoice_payment_applications`, restores `amount_paid` to lease credit, zeros invoice balances, voids invoice-owned ledger charge (`voidEntry`) + applied payment settlement posts; legacy-linked charges voided via payment loop. `cancelPaymentWithLedger` reverses application (or claws back void-created credit) then existing cancel+ledger void. Allocate consumes lease credit via `consumeLeaseCreditOnClient` before payment apply (`creditConsumedAmount`). **0073 assumed for ledger columns; no migration apply/deploy.** FX reverse left to NHO-33.
- Impact: `packages/data-access/src/invoices/*`; `apps/web-manager/src/api/finance/finance-write-transaction.ts`; `post-payment-ledger` `voidLedgerEntriesForInvoice`.
- Tests: data-access void/unwind/ledger + reverseApplication + credit consume (28); web-manager post-payment-ledger + invoice + payments route (34); web-manager typecheck clean.

## 2026-12-14
- Type: Feature
- Description: NHO-30 issue-before-collect (app code only). Domain `buildPeriodInvoiceDraft` (rent + recurring templates); `InvoiceRepository.issueInvoice` inserts invoice + `invoice_line_items`, posts ledger charge `source_type=invoice` / `source_id={invoiceId}:charge`, or LINKS legacy Phase 2 payment charge for same lease+period (`ledger_charge_event_id` + `legacy_charge_linked`) without double-post. API `POST /api/invoices` + Zod `parseIssueInvoiceInput`; minimal issue UI on invoice panel. Mark-paid remains settlement-only (guard in payment ledger caller). **Depends on prepared migrations 0073+ — Marc must apply before prod deploy.** No migration apply; NHO-31 allocate next.
- Impact: `packages/domain/src/invoices/*`; `packages/data-access` invoice + lease charge templates list; `packages/api-contracts` issue invoice; `apps/web-manager` invoice API/route/UI + ledger mark-paid guard.
- Tests: domain draft builder; data-access issueInvoice (new charge + legacy link); web-manager issueInvoice service (mocked repo).

## 2026-12-14
- Type: Feature
- Description: COMPLETE ledger-primary financial cutover (Marc-approved, no prolonged dual-run). Extended finance ledger repo with void/reverse + reporting aggregates; transactional ops+ledger writes for payment/expense/recurring/cancel; fail-hard expense posts (0071 live); READ paths (revenues/expenses/reports/export/dashboard paid/owner income/move-out suggested held) read ledger with no silent payments fallback for money KPIs. Ops payments tables kept for workflow lists/status. NHO-32 void/cancel brought forward; Phase 3 invoice/FX not started.
- Impact: `packages/data-access/src/finance/*`; `apps/web-manager/src/api/finance/*`; payment/expense/recurring routes; page data loaders; owner portal; move-out deposit context.
- Tests: domain/data-access + focused web-manager vitest; web-manager typecheck (see agent run).

## 2026-12-14
- Type: Feature + Deploy
- Description: Completed Phase 2 ledger-primary transition. Discovered missing 0035 catalog seed → applied `0072` restore. Dry-run + applied historical backfill (1154 posts; reconcile diff 0). Cut manager/owner money KPIs to ledger; transactional posts + NHO-32 void slice for expense update/delete and payment cancel. Updated finance-controls.md. NHO-2 Partial and WhatsApp deferred; Phase 3 not started.
- Impact: live ledger 1154 rows; `0072_restore_finance_ledger_catalog.sql`; backfill script; ledger reporting repos; revenues/expenses/reports/dashboard/owner cutover; `10-PHASE2_EVIDENCE.md`.
- Tests: domain 16; data-access 24; focused web-manager 31; typecheck clean; live post-backfill reconcile OK.

## 2026-12-14
- Type: Deploy
- Description: Applied migration `0071_finance_ledger_posting_guards.sql` under Marc approval. Verified idempotency unique index `uq_finance_ledger_entries_posted_source_idempotency`, account `operating_expense`, and category `operating_expense_charge` live. No app deploy or financial backfill. Phase 3 not started.
- Impact: live `finance_ledger_*` catalog/index; Phase 2 evidence/backlog/README updated.
- Tests: live SQL verification queries (index + account + category).

## 2026-12-14
- Type: Feature + Docs
- Description: Phase 2 (NHO-20–24) ledger foundation implemented in workspace — posting service, dual-write wiring, deposit liability, move-out closure/proration, dual-run reconcile. Evidence `10-PHASE2_EVIDENCE.md` + backlog/README updated. Migration `0071` prepared only; no production apply/deploy/backfill. Expense posts soft-skip until 0071. NHO-2 Partial and WhatsApp deferred preserved. Phase 3 not started.
- Impact: domain/data-access finance packages; web-manager finance dual-write paths; `0071_finance_ledger_posting_guards.sql`; `10-PHASE2_EVIDENCE.md`; `04-BACKLOG.md` Phase 2 statuses.
- Tests: domain 16; data-access 18; focused web-manager vitest 37; web-manager typecheck clean.

## 2026-12-14
- Type: Feature
- Description: NHO-21–24 Phase 2 dual-write wiring — shared ledger posting helpers (payment/expense/move-out refund + closure snapshot hash); wire createPayment/markPaymentPaid, lease initial charges + external deposit, PawaPay finalize, generateMonthlyCharges RETURNING+charge posts, createExpense, move-out V1 completion snapshot; deposit exclusion on dashboard/owner paid totals; dual-run reconcile helper. Migration `0071` still not applied (expense category depends on it). Void/adjust and retention-as-revenue deferred (NHO-32 / Phase 3).
- Impact: `apps/web-manager/src/api/finance/*`, payment/expense/lease/move-out/pawapay/generate-recurring routes; `packages/data-access` payment generate + move-out closure columns; owner portal + dashboard snapshot deposit filters; `finance-ledger-reconcile.ts`.
- Tests: domain/data-access + focused web-manager vitest (posting, reconcile, move-out, generate-recurring, owner deposit exclusion).

## 2026-12-14
- Type: Feature
- Description: NHO-20 Phase 2 finance posting foundation on existing `finance_ledger_*` — domain post types/helpers (payment→ledger mapping, deposit liability invariant, ops↔ledger reconciliation), move-out end-date proration, data-access ledger repository with org-scoped idempotent post/batch, prepared migration `0071` (idempotency unique index + operating_expense account/category). No call-site wiring (NHO-21+); migration not applied.
- Impact: `packages/domain/src/finance/*`, proration end helper, `packages/data-access/src/finance/*`, `db/migrations/0071_finance_ledger_posting_guards.sql`, domain vitest script.
- Tests: `pnpm -C packages/domain test` 16 passed; `pnpm -C packages/data-access test` 18 passed.

## 2026-12-13
- Type: Security
- Description: Defense-in-depth repository inserts for `createPayment` and `createExpense`: payments insert only when lease id, organization_id, and tenant_id align; expenses insert only when property (and optional unit) belong to the organization, with org-level expenses gated on organizations row.
- Impact: `packages/data-access` payment and expense postgres repositories; `finance-create-scope.repository.test.ts`. Call sites unchanged; mismatches throw `LEASE_NOT_FOUND` / `EXPENSE_SCOPE_NOT_FOUND` instead of returning undefined rows.
- Tests: `pnpm -C packages/data-access test` (invoice + finance scope suites).

## 2026-12-14
- Type: Security + Deploy
- Description: Applied `0070` public-media org/self-scoped write policies under Marc approval. Verified anon read 200 / anon write denied; own-org upload allowed; cross-org upload/delete denied; own avatar allowed. Marketplace/listing images still 200. Closed Phase 1 with outstanding WhatsApp App Secret (deferred) and NHO-2 Partial. No Phase 2.
- Impact: live Storage policies; evidence/backlog Phase 1 closure; `0070` + path-auth helpers/tests.
- Tests: live Storage policy probes (two-org users); `documents-storage.test.ts` 5 passed.

## 2026-12-14
- Type: Security
- Description: Investigated public-media probe: upload used service role (not anonymous); anon INSERT/DELETE denied; public SELECT intentional. Confirmed authenticated write policies are bucket-wide (cross-org risk). Prepared migration `0070` (org/self-scoped writes) + path-auth regression tests. Documented WhatsApp App Secret as deferred while preserving HMAC.
- Impact: `0070_public_media_org_scoped_write_policies.sql`; `public-media.ts` auth helpers; evidence/backlog.
- Tests: `documents-storage.test.ts` 5 passed (incl. 0070 path authorization).

## 2026-12-13
- Type: Deploy + Config
- Description: Phase 1 Storage deploy executed under Marc approval. Confirmed WAL backup signals; applied `0069` then synced `0067`/`0068` (documents/maintenance-photos already private); pushed `fbb656c` to main (Vercel production live). Smoke: unauth document routes 401; public CDN denied; signed legacy media 200; marketplace images signed; public-media probe 200; WhatsApp unsigned 401. `WHATSAPP_APP_SECRET` unavailable to agent — manual Vercel env required. NHO-2 remains Partial. No Phase 2.
- Impact: live Storage buckets; production web-manager; `09-PHASE1_EVIDENCE.md`; backlog statuses; ordered migration runner script.
- Tests: production smoke as recorded in evidence; prior vitest/typecheck green for Phase 1 commit.

## 2026-12-13
- Type: API + Frontend + Security
- Description: Phase 1 operational readiness before Storage privatisation. Audited documents/maintenance-photos consumers; split intentional public media to prepared `public-media` bucket (`0069`); signed display resolution for legacy documents media; maintenance photo path validation + operator POST signing; createPayment/createExpense SQL org joins; fixed document-communication-context TS fixtures; deploy runbook with WHATSAPP_APP_SECRET sequence.
- Impact: public-media helpers/uploads; listing/marketplace/org/email/mobile lease media resolve; maintenance parsePhotoUrls; payments/expenses repos; `0067`/`0068`/`0069`; `09-PHASE1_EVIDENCE.md`; backlog; `runbooks/phase1-storage-deploy-sequence.md`.
- Tests: web-manager typecheck clean; data-access 13 passed; focused Phase 1 security/vitest suites green.

## 2026-12-12
- Type: Test
- Description: Strengthened NHO-42 two-org IDOR coverage after discovery: P0 cross-org 404 cases on properties/units/tenants/leases/payments/expenses `[id]` routes; fixed route fixtures broken by NHO-55 membership/role expectations (`manager` → landlord/PM + memberships).
- Impact: route tests + `09-PHASE1_EVIDENCE.md` NHO-42 section. (SQL org-join hardening completed 2026-12-13.)
- Tests: 35 passed across org-idor + P0 `[id]` route suites.

## 2026-12-12
- Type: API + Frontend + Security
- Description: Phase 1 Nhood Orbit security (NHO-40/41/42/55). Authorized document downloads (operator + tenant) with path extraction for legacy public URLs; maintenance photos remediate-to-private path (signed URL rewriting); empty team-function PM write fail-closed; units require MANAGE_PROPERTIES; WhatsApp POST HMAC (`WHATSAPP_APP_SECRET`). Prepared Storage migrations 0067/0068 — **not applied**. NHO-2 remains Partial. Stopped before Phase 2.
- Impact: document download routes/UI; `documents-storage*`; maintenance photo signing; `permissions.ts`; units create/update/delete; WhatsApp webhook; `db/migrations/0067_*`, `0068_*`; `09-PHASE1_EVIDENCE.md`; backlog statuses.
- Tests: 33 focused vitest cases passed (storage paths, document-file, permissions, units, WhatsApp HMAC, org-idor, mobile documents). web-manager typecheck: only pre-existing `document-communication-context.test.ts` fixture errors.

## 2026-12-12
- Type: Other
- Description: Phase 0 (NHO-0…6) infrastructure verification completed after Marc approval. Confirmed live `documents` Storage bucket public (unauth CDN read) → NHO-40 P0; `postgres` rolbypassrls with server-side auth primary; PostHog≠module 20; interfaces=internal notes; PawaPay reuse / live MM Outside. NHO-2 partial (runbook written; dashboard PITR retention/clone drill open). No application code, migrations, or production config changes. Stopped pending Phase 1 approval.
- Impact: `docs/partenership/nhood-orbit/04-BACKLOG.md`, `08-PHASE0_VERIFICATION.md`, `runbooks/vendor-backup-restore.md`, `README.md`, `02-CAPABILITY_MATRIX.md` (REQ-DOC-03).
- Tests: deferred (verification / documentation only; read-only SQL + Storage HEAD probes)

## 2026-12-12
- Type: Other
- Description: Revised Nhood Orbit Core implementation backlog in place — resequenced phases (security + ledger before white-label), strengthened finance/security/IO task definitions, assessed NHO-55–64 (keep/merge/Outside/safeguard). No application implementation; awaiting Marc approval (NHO-0).
- Impact: `docs/partenership/nhood-orbit/04-BACKLOG.md`, `05-IMPLEMENTATION_PLAN.md`, `00-EXECUTIVE_SUMMARY.md`, `03-GAP_ANALYSIS.md`, `06-PILOT_READINESS.md`, `07-ARCHITECTURAL_DECISIONS.md`, `01-REQUIREMENTS.md`, `README.md`; agent-store export under `docs/partnerships/nhood-orbit/`.
- Tests: deferred (documentation / planning only)

## 2026-12-12
- Type: Other
- Description: Registered white-label Core pilot engineering context for agent discovery — link from `project-context.md` and AGENTS.md required-context path. No product behavior change; planning doc already on main (`docs/context/white-label-core-pilot.md`).
- Impact: `project-context.md`, `AGENTS.md`; points agents at Core modules, acceptance criteria, reuse of Tawk/PostHog, and ledger constraints before partner work.
- Tests: deferred (documentation only)

## 2026-12-12
- Type: Other
- Description: Corrected documentation drift. ADR-001 now records the realized monorepo (`web-manager`, `mobile-tenant`, `desktop`; shared `domain`, `api-contracts`, `data-access`; PostgreSQL via `pg` and SQL migrations) with a dated amendment. AGENT_RULES and root AGENTS.md now treat landlord/property_manager as organization operators with write access, and state that root `pnpm lint|typecheck|test|build` target web-manager only while root lint is TypeScript checking.
- Impact: `docs/decisions/ADR-001.md`, `docs/blueprint/ai/AGENT_RULES.md`, `AGENTS.md`, `SYSTEM_DESIGN.md`, `README.md`
- Tests: deferred (documentation only)

## 2026-08-26
- Type: Frontend + API
- Description: Book Demo popup on the landing page — email gate, 2-step form (details + Kinshasa weekday slots 09:00–17:00 / 30 min / 14 days), Resend to marcilungambuyu@gmail.com, Google Calendar stubbed. Removed dedicated `/demo` page.
- Impact: `book-demo-modal.tsx`, `book-demo-button.tsx`, `book-demo-context.tsx`, `lib/demo-booking.ts`, `api/demo-requests`, landing/nav/footer/WhatsApp CTAs, root layout provider; deleted `demo/page.tsx` and `public-demo-request-form.tsx`.
- Tests: `demo-booking.test.ts` (slot rules)

## 2026-08-26
- Type: Frontend
- Description: Mobile responsiveness for public landing + auth — hamburger menu (replacing chip strip), tighter mobile paddings/CTAs, footer 2-col on small screens, auth pages use min-h-dvh with compact logo and 44px touch targets.
- Impact: `public-site-navbar.tsx`, `public-landing-hero.tsx`, `public-site-footer.tsx`, `public-whatsapp-contact.tsx`, `public-marketplace-carousel.tsx`, `platform-logo-link.tsx`, `page.tsx`, `demo/page.tsx`, `login`, `signup`, `forgot-password`, `reset-password`, `account-type`.
- Tests: deferred (manual mobile viewport QA)

## 2026-08-26
- Type: Frontend
- Description: Landing polish — removed navbar subtitle under Haraka Property; reframed rent feature copy around receiving rents via Mobile Money or bank transfer (no fake product screenshots; none exist in repo assets).
- Impact: `public-site-navbar.tsx`, `public-site-data.ts`, rent visual block in `page.tsx`.
- Tests: deferred (marketing copy/UI)

## 2026-08-26
- Type: Frontend
- Description: Redesigned the public landing page in a DoorLoop-inspired layout for landlords/managers: brand-forward hero, operations feature sections, secondary one-row marketplace carousel (search bar removed from homepage), demo booking page + API, and compact WhatsApp contact. No unsupported product claims (AI, screening, QuickBooks, etc.).
- Impact: `apps/web-manager/src/app/page.tsx`, `public-site-data.ts`, `globals.css`, new `public-landing-hero.tsx`, `public-marketplace-carousel.tsx`, `public-whatsapp-contact.tsx`, `public-demo-request-form.tsx`, `/demo`, `/api/demo-requests`; removed `public-hero-carousel.tsx`; navbar/footer CTAs updated; `NEXT_PUBLIC_CONTACT_WHATSAPP` in `.env.example`.
- Tests: deferred (marketing UI; typecheck clean for new files; pre-existing test fixture TS errors unrelated)

## 2026-08-06
- Type: Frontend
- Description: Rebuilt the public navbar around Solutions / Fonctionnalités / Catalogue / Tarifs, with stronger Se connecter + Créer un compte CTAs; removed Cas d'usage from nav.
- Impact: Updated `apps/web-manager/src/components/public-site-navbar.tsx` and landing Solutions section copy in `apps/web-manager/src/app/page.tsx`.
- Tests: deferred (marketing nav UI)

## 2026-08-06
- Type: Frontend
- Description: Replaced the static landing-page cover hero with a 3-slide split carousel (property management → catalogue → tenant app) and moved the marketplace search form into a strip directly under the carousel.
- Impact: Added `apps/web-manager/src/components/public-hero-carousel.tsx`; updated `apps/web-manager/src/app/page.tsx` and `apps/web-manager/src/app/globals.css`.
- Tests: deferred (UI-only marketing surface; typecheck clean for new files)

## 2026-07-04
- Change type: Web + Frontend
- Description: Normalized country inputs to select dropdowns restricted to the DRC, corrected the city select component to show only the 35 official administrative cities, and replaced all province text inputs with a custom dropdown select populated with the 26 official provinces of the DRC.
- Impact: Created `apps/web-manager/src/components/province-select.tsx`; updated `apps/web-manager/src/components/city-select.tsx`, `property-create-form.tsx`, `owner-client-create-panel.tsx`, `owner-client-edit-form.tsx`, `organization-settings-form.tsx`, and `operator-profile-panel.tsx`.
- Tests: `pnpm typecheck` ✓, `pnpm lint` ✓, `pnpm test` ✓.

## 2026-05-10
- Change type: Web + Performance
- Description: Reduced owner-portal login-to-dashboard latency by removing duplicate dashboard portfolio load, replacing middleware exact-count auth checks with existence checks, and adding owner-scoped lease/payment repository queries.
- Impact: Updated `apps/web-manager/src/app/owner-portal/dashboard/layout.tsx`, `apps/web-manager/src/middleware.ts`, `apps/web-manager/src/lib/owner-portal/server-session.ts`, `apps/web-manager/src/lib/owner-portal/owner-portfolio.ts`, `packages/data-access/src/leases/tenant-lease-record.types.ts`, `packages/data-access/src/leases/postgres-tenant-lease.repository.ts`, `packages/data-access/src/payments/payment-record.types.ts`, and `packages/data-access/src/payments/postgres-payment.repository.ts`.
- Tests: `pnpm -C apps/web-manager typecheck` ✓.

## 2026-05-10
- Change type: Mobile + Infra
- Description: Fixed EAS Android autolinking namespace mismatch by adding explicit React Native CLI dependency for tenant mobile.
- Impact: Added `@react-native-community/cli` to `apps/mobile-tenant/package.json` devDependencies so autolinking reads full RN config and uses Expo package import metadata (`expo.modules.ExpoModulesPackage`).
- Tests: `pnpm -C apps/mobile-tenant typecheck` ✓, `pnpm -C apps/mobile-tenant react-native config` shows `import expo.modules.ExpoModulesPackage;`.

## 2026-05-10
- Change type: Mobile + Infra
- Description: Added an Android Gradle post-processing hook to correct generated autolinking import namespace from `expo.core.ExpoModulesPackage` to `expo.modules.ExpoModulesPackage` on EAS.
- Impact: Updated `apps/mobile-tenant/android/app/build.gradle` to patch `PackageList.java` after `generateAutolinkingPackageList` and before Java compile.
- Tests: Cloud repro logs confirmed failure location in generated `PackageList.java`; local Java/Gradle execution not available in this environment.

## 2026-05-10
- Change type: Mobile + Infra
- Description: Fixed tenant mobile invalid-hook-call crash by deduplicating React resolution across pnpm workspace and metro resolver paths.
- Impact: Added workspace pnpm overrides for `react` and `react-dom` in `package.json`; added monorepo-safe metro resolver pinning in `apps/mobile-tenant/metro.config.js`.
- Tests: Verified `react` resolves identically from app and `expo-router` contexts (`19.0.0`); Expo dev server starts after cache clear.

## 2026-05-10
- Change type: Mobile + Infra
- Description: Completed APK preflight dependency fixes for Expo SDK 53 and reduced Expo Doctor warnings.
- Impact: Installed `expo-font` and aligned `@expo/vector-icons` to Expo-compatible range in `apps/mobile-tenant/package.json`; updated `apps/mobile-tenant/metro.config.js` to preserve Expo default `watchFolders`/`nodeModulesPaths` while keeping monorepo React dedupe.
- Tests: `CI=1 npx expo-doctor` improved from 4 failures to 1 remaining advisory (non-CNG app.json sync warning).

## 2026-05-10
- Change type: Mobile
- Description: Fixed TypeScript error set in the top two failing mobile files by normalizing API payload shapes and removing stale field assumptions.
- Impact: Updated `apps/mobile-tenant/app/(tabs)/maintenance/[id].tsx` and `apps/mobile-tenant/app/(tabs)/account/documents.tsx` with strict local view models and safe parsing defaults.
- Tests: `pnpm -C apps/mobile-tenant typecheck` no longer reports errors from those two files.

## 2026-05-10
- Change type: Mobile
- Description: Continued TypeScript cleanup for messaging/auth flow and removed stale contract-shape assumptions.
- Impact: Updated `apps/mobile-tenant/app/(tabs)/messages/[id].tsx` and `apps/mobile-tenant/app/(auth)/accept-invite.tsx` with strict normalized view models for API payloads.
- Tests: `pnpm -C apps/mobile-tenant typecheck` no longer reports errors from those two files.

## 2026-05-10
- Change type: Mobile
- Description: Completed current tenant-mobile TypeScript cleanup wave and removed all remaining compile errors.
- Impact: Updated `apps/mobile-tenant/app/(tabs)/account/index.tsx`, `apps/mobile-tenant/app/(tabs)/index.tsx`, `apps/mobile-tenant/app/(tabs)/messages/index.tsx`, `apps/mobile-tenant/app/(tabs)/payments.tsx`, and extended optional lease fields in `apps/mobile-tenant/src/lib/api-contracts-types.ts`.
- Tests: `pnpm -C apps/mobile-tenant typecheck` ✓ (no errors).

## 2026-05-08
- Change type: Mobile + API
- Description: Updated tenant mobile Accueil header to show tenant name and rented-place address, and overhauled tenant Paiements screen to match the new visual design (due summary card, search/filter row, year/month grouped history, and status badges).
- Impact: Updated `apps/mobile-tenant/app/(tabs)/index.tsx` and `apps/mobile-tenant/app/(tabs)/payments.tsx`; extended `GET /api/mobile/lease` response in `apps/web-manager/src/app/api/mobile/lease/route.ts` with `rentalAddress`, `propertyName`, and `unitLabel`; adjusted lease route tests.
- Tests: `pnpm -C apps/mobile-tenant typecheck` ✓, `pnpm -C apps/web-manager exec vitest run src/app/api/mobile/lease/route.test.ts` ✓.

## 2026-05-08
- Change type: Mobile
- Description: Redesigned tenant mobile Profil screen to match the new visual reference (avatar header, lease/rent summary cards, account settings list with icons, logout card, support banner) while preserving sign-out and account navigation flows.
- Impact: Updated `apps/mobile-tenant/app/(tabs)/account/index.tsx`; added explicit account stack registration for `edit-profile` in `apps/mobile-tenant/app/(tabs)/account/_layout.tsx`.
- Tests: `pnpm -C apps/mobile-tenant typecheck` ✓.

## 2026-05-08
- Change type: Mobile
- Description: Redesigned tenant account subpages (`Mon bail`, `Documents`, and `Modifier le profil`) to match new mobile references, and fixed account/profile auth glitch by waiting for auth-session bootstrap before protected API fetches.
- Impact: Updated `apps/mobile-tenant/app/(tabs)/account/lease.tsx`, `apps/mobile-tenant/app/(tabs)/account/documents.tsx`, `apps/mobile-tenant/app/(tabs)/account/edit-profile.tsx`, and `apps/mobile-tenant/app/(tabs)/account/index.tsx` (session-readiness guards + clearer expired-session handling).
- Tests: `pnpm -C apps/mobile-tenant typecheck` ✓.

## 2026-05-08
- Change type: Mobile
- Description: Fixed remaining profile-screen false unauthenticated state and removed fake identity fallback values.
- Impact: Updated `apps/mobile-tenant/app/(tabs)/account/index.tsx` so profile API result is source of truth for blocking auth errors while lease-summary fetch is treated as optional, and replaced hardcoded placeholder name/email with real tenant/session-derived display.
- Tests: `pnpm -C apps/mobile-tenant typecheck` ✓.

## 2026-05-08
- Change type: Mobile
- Description: Diagnosed profile/edit-profile "Pas de connexion" false-offline state caused by non-JSON API host responses; hardened client-side API error mapping to surface HTTP/config issues clearly instead of generic offline.
- Impact: Updated `apps/mobile-tenant/src/lib/api-client.ts` to preserve non-JSON HTTP failures (status/content-type/location) as `INTERNAL_ERROR` and only return `NETWORK_ERROR` for true transport failures; aligned local `apps/mobile-tenant/.env` API base URL to non-www host per project docs.
- Tests: `pnpm -C apps/mobile-tenant typecheck` ✓.

## 2026-05-08
- Change type: Mobile
- Description: Recovery fix for auth regression and profile endpoint mismatch in hosted environment. Restored canonical mobile API host to avoid cross-host redirect auth-header loss, and made profile/edit-profile screens resilient when `/api/mobile/profile` is unavailable by falling back to lease tenant identity.
- Impact: Updated `apps/mobile-tenant/src/lib/env.ts`, `apps/mobile-tenant/.env`, `apps/mobile-tenant/.env.example`, `apps/mobile-tenant/README.md`, `apps/mobile-tenant/app/(tabs)/account/index.tsx`, and `apps/mobile-tenant/app/(tabs)/account/edit-profile.tsx`.
- Tests: `pnpm -C apps/mobile-tenant typecheck` ✓.

## 2026-05-08
- Change type: Mobile
- Description: Added Haraka Pay brand icon assets for tenant mobile app launcher icon.
- Impact: Added `apps/mobile-tenant/assets/icon.png` and `apps/mobile-tenant/assets/adaptive-icon.png` generated from `apps/web-manager/public/brand/haraka-pay-logo.svg` (copied to `apps/mobile-tenant/assets/haraka-pay-logo.svg` as source).
- Tests: not run (asset-only change).

## 2026-05-08
- Change type: Mobile
- Description: Renamed mobile app display name to Mon Espace.
- Impact: Updated Expo app name in `apps/mobile-tenant/app.json` and iOS launcher display name (`CFBundleDisplayName`) in `apps/mobile-tenant/ios/HhousingTenant/Info.plist`.
- Tests: not run (config metadata change only).

## 2026-05-08
- Change type: Mobile + API
- Description: Disabled tenant-side payment validation from mobile app; payment status updates are now reserved for admin web workflows.
- Impact: Updated `apps/mobile-tenant/app/(tabs)/payments.tsx` (removed pay/confirm modal and replaced with manual-processing notice), updated `apps/mobile-tenant/app/(tabs)/index.tsx` CTA copy to avoid pay-action implication, and updated `apps/web-manager/src/app/api/mobile/payments/[id]/pay/route.ts` to always return `403 FORBIDDEN` for authenticated tenant requests.
- Tests: `pnpm -C apps/mobile-tenant typecheck` ✓, `pnpm -C apps/web-manager exec vitest run 'src/app/api/mobile/payments/[id]/pay/route.test.ts'` ✓.

## 2026-05-08
- Change type: Mobile
- Description: Fixed maintenance photo-picker crash when tapping "Ajouter une photo" on iOS.
- Impact: Added missing iOS photo-library permission usage description in `apps/mobile-tenant/ios/HhousingTenant/Info.plist`; hardened picker flow in `apps/mobile-tenant/app/(tabs)/maintenance/index.tsx` with explicit permission check, safe asset access, and error handling.
- Tests: `pnpm -C apps/mobile-tenant typecheck` ✓.

## 2026-05-08
- Change type: Mobile + API
- Description: Added compact rented-home photo preview on tenant Accueil page.
- Impact: Extended `GET /api/mobile/lease` response with `rentalPhotoUrl` in `apps/web-manager/src/app/api/mobile/lease/route.ts`; updated route test in `apps/web-manager/src/app/api/mobile/lease/route.test.ts`; rendered a small house/unit image card in `apps/mobile-tenant/app/(tabs)/index.tsx` when photo is available.
- Tests: `pnpm -C apps/mobile-tenant typecheck` ✓, `pnpm -C apps/web-manager exec vitest run src/app/api/mobile/lease/route.test.ts` ✓.

## 2026-05-08
- Change type: Mobile
- Description: Fixed Android top-inset overlap by migrating app safe-area handling to `react-native-safe-area-context`.
- Impact: Wrapped app root with `SafeAreaProvider` in `apps/mobile-tenant/app/_layout.tsx` and switched `SafeAreaView` imports from `react-native` to `react-native-safe-area-context` in main tenant screens and shared `apps/mobile-tenant/src/components/screen-shell.tsx`.
- Tests: `pnpm -C apps/mobile-tenant typecheck` ✓.

## 2026-05-08
- Change type: Mobile
- Description: Fixed lease screen monthly rent amount overflow on larger values.
- Impact: Updated `apps/mobile-tenant/app/(tabs)/account/lease.tsx` to make the monthly amount text responsive (`numberOfLines`, `adjustsFontSizeToFit`, `minimumFontScale`) and constrained the right-side amount container width/shrink behavior.
- Tests: `pnpm -C apps/mobile-tenant typecheck` ✓.

## 2026-05-08
- Change type: Mobile
- Description: Redesigned tenant login screen to match the new visual direction and updated heading text to Mon Espace.
- Impact: Updated `apps/mobile-tenant/app/(auth)/login.tsx` with refreshed layout, icon-based inputs, improved spacing/typography, and footer copy while preserving existing sign-in behavior.
- Tests: `pnpm -C apps/mobile-tenant typecheck` ✓.

## 2026-05-08
- Change type: Mobile + Infra
- Description: Added Expo EAS build configuration for Android testing APK generation.
- Impact: Added `apps/mobile-tenant/eas.json` with `preview` profile (`android.buildType=apk`, internal distribution) and `production` profile (`android.buildType=app-bundle`).
- Tests: not run (build-config file only).

## 2026-04-19 (Late Evening)
- Change type: DB + Security Hardening (RLS Policy Model Correction)
- Description: Removed blanket/global deny RLS policies from shared app tables and switched to explicit allow-only model (implicit deny by default). This fixes authenticated user read-path regressions (notably login/account routing that depends on `organization_memberships` reads via Supabase client).
- Impact: Added `db/migrations/0044_drop_global_deny_rls_policies.sql`; dropped all `deny_*` policies created by baseline migration while keeping explicit org-scoped allow policies.
- Tests: `pnpm -C apps/web-manager typecheck` ✓; Supabase verification query confirms zero `deny%` policies remaining; security advisors now show only 3 expected `rls_enabled_no_policy` infos (`audit_logs`, `finance_ledger_accounts`, `finance_ledger_categories`) + 1 auth warning (`auth_leaked_password_protection`).

## 2026-04-20
- Change type: Frontend + Invoices UX
- Description: Refactored manager invoices UI into a more realistic invoice workflow with row-click detail opening, issuer/tenant context, and menu-based row actions (download + void) instead of inline void controls.
- Impact: Updated `apps/web-manager/src/app/dashboard/invoices/page.tsx` to load organization metadata and pass it to the panel; updated `apps/web-manager/src/components/invoice-management-panel.tsx` with branded invoice header (company + logo), action-menu controls in the Actions column, full-row click behavior, and printable/downloadable invoice output.
- Tests: `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-20
- Change type: API + Email + Invoices
- Description: Added shared invoice document template mirroring real-world invoice structure and reused it for manager downloads plus tenant paid-invoice emails with downloadable attachment.
- Impact: Added `apps/web-manager/src/lib/invoices/invoice-document.ts`; updated `apps/web-manager/src/components/invoice-management-panel.tsx` to render/download from shared template; updated `apps/web-manager/src/api/payments/payment.ts` to generate invoice HTML email + attach invoice file; updated `apps/web-manager/src/lib/email/resend.ts` with raw-HTML sender; updated `apps/web-manager/src/app/api/payments/[id]/route.ts` to use raw HTML sender for invoice delivery.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager exec vitest run 'src/app/api/payments/[id]/route.test.ts' 'src/api/invoices/invoice.test.ts'` ✓.

## 2026-04-19 (Evening)
- Change type: DB + Security Hardening (RLS Baseline Policies)
- Description: Completed 4-phase RLS enablement across all 37 public tables + created comprehensive baseline RLS policies for all 111 table-objects (27 tables × org-scoped policies + 21 complex join-scoped policies + helper function). All 4 phases applied and validated green (25/25 smoke tests pass on org, team, invites, templates routes; typecheck clean; advisors show 0 `rls_disabled_in_public`, 111 `rls_enabled_no_policy`). New baseline policies implement org-scoped READ-only posture for authenticated users + deny-all for writes, with service-role-only bypass (server-side API access unaffected by `rolbypassrls=true` on postgres role). Helper function `user_org_ids()` centralizes org membership check for all policies.
- Impact: All 4 phases applied (0038-0041), validated passing. Created `db/migrations/0042_baseline_rls_policies_service_role_only.sql` with 111 baseline policies organized by phase grouping + metadata tables.
- Tests: Phase 1: 25/25 tests pass, typecheck clean. Phase 2: 25/25 tests pass, typecheck clean. Phase 3: 25/25 tests pass, typecheck clean. Phase 4: 25/25 tests pass, typecheck clean. Post-Phase-4 advisors: 0 `rls_disabled_in_public` + 111 `rls_enabled_no_policy`.

## 2026-04-19
- Change type: DB + Security Hardening
- Description: Added phased migrations to enable RLS safely across all `public` tables in four rollout waves (support/invites, collaboration/listings, finance/workflows, then core/auth tables).
- Impact: Added `db/migrations/0038_enable_rls_phase_1_support_and_invites.sql`, `db/migrations/0039_enable_rls_phase_2_collaboration_and_listings.sql`, `db/migrations/0040_enable_rls_phase_3_finance_and_workflows.sql`, and `db/migrations/0041_enable_rls_phase_4_core_entities_and_auth.sql`.
- Tests: All 4 phases validated passing with 25/25 smoke tests ✓, typecheck clean ✓.

## 2026-04-18
- Change type: Web + Team UX
- Description: Improved team members display from card-based layout to a clean table UI with columns for member name, contact status, email, and role. Added action buttons in the table for managers to configure member roles directly.
- Impact: Updated `apps/web-manager/src/components/team-management-panel.tsx` to render members in a responsive table instead of card layout with status badge, role tags, and inline configure button.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-05-08
- Change type: Mobile
- Description: Replaced removed login welcome heading with brand logo in header area.
- Impact: Updated `apps/mobile-tenant/app/(auth)/login.tsx` to render app logo image above Mon Espace title.
- Tests: `pnpm -C apps/mobile-tenant typecheck` ✓.

## 2026-04-18
- Change type: Web + API + Auth UX
- Description: Added operator self-profile flow with header avatar entry and moved logout action out of organization settings into the user profile page. Tightened organization settings write authority to account owner only, and removed transitional non-owner full-access fallback in dashboard access resolution.
- Impact: Added `apps/web-manager/src/app/dashboard/profile/page.tsx`, `apps/web-manager/src/components/operator-profile-panel.tsx`, `apps/web-manager/src/components/dashboard-user-avatar-link.tsx`; updated `apps/web-manager/src/app/dashboard/layout.tsx`, `apps/web-manager/src/app/dashboard/organization/page.tsx`, `apps/web-manager/src/components/organization-settings-form.tsx`, `apps/web-manager/src/app/api/organization/route.ts`, and `apps/web-manager/src/lib/dashboard-access.ts`; updated tests in `apps/web-manager/src/app/api/organization/route.test.ts`.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓, `pnpm build` ✓.

## 2026-04-18
- Change type: Web + Permissions + Tests
- Description: Removed landlord-specific dashboard access shortcut and aligned section authority to account-owner semantics plus explicit permission checks. Also fixed stale route test mocks for property client reassignment to include membership context required by audit actor resolution.
- Impact: Updated `apps/web-manager/src/lib/dashboard-access.ts` (operator-wide account-owner access model), updated `apps/web-manager/src/app/api/properties/[id]/client/route.test.ts` (session membership mock shape).
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓, `pnpm build` ✓.

## 2026-04-18
- Change type: Web + API + Permissions
- Description: Refactored team admin-assignment authority to remove landlord-only hardcoding. ADMIN function assignment now depends on explicit authority (account owner or organization-admin permission), and Team UI messaging now reflects that model.
- Impact: Updated `apps/web-manager/src/api/organizations/team-members.ts` escalation checks, `apps/web-manager/src/app/dashboard/team/page.tsx` admin-assignability computation, `apps/web-manager/src/components/team-management-panel.tsx` admin gating copy, and `docs/context/roles-and-auth.md` authority wording.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager exec vitest run 'src/app/api/organizations/members/[id]/functions/route.test.ts'` ✓.

## 2026-04-18
- Change type: API + Audit Coverage Hardening
- Description: Completed exhaustive operator-side audit instrumentation across remaining mutation routes/services. Added audit events for owner/client create-update-invite, tenant update/delete/invite, document upload-delete, listings upsert, application review + convert, tasks create-update-delete, calendar events create-update-delete, organization settings update + organization creation, email templates create-update-delete, property update-delete-owner reassignment, unit update-delete, lease update/finalize/draft-email/invite-resend, invoice void, and manager conversation start/send.
- Impact: Updated service-layer modules `apps/web-manager/src/api/properties/owner-clients.ts`, `apps/web-manager/src/api/owners/owner-invitations.ts`, `apps/web-manager/src/api/tenants/tenant-invitations.ts`, `apps/web-manager/src/api/documents/document.ts`, `apps/web-manager/src/api/leases/move-out.ts`, `apps/web-manager/src/api/invoices/invoice.ts`, `apps/web-manager/src/api/messages/message.ts`, `apps/web-manager/src/api/organizations/create-organization.ts`; updated route handlers under `apps/web-manager/src/app/api/**` for listings, applications, tasks, calendar-events, organization, email-templates, tenants/[id], units/[id], properties/[id], properties/[id]/client, leases/[id], and move-out routes; improved shared helper `apps/web-manager/src/api/audit-log.ts` to accept either session-based or explicit organization/member context.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager exec vitest run src/app/api/organization/route.test.ts src/app/api/organizations/members/route.test.ts 'src/app/api/payments/[id]/route.test.ts' 'src/app/api/tenants/[id]/route.test.ts' 'src/app/api/units/[id]/route.test.ts src/api/leases/lease.test.ts src/api/tenants/create-tenant.test.ts` ✓.

## 2026-04-18
- Change type: Web + API + Audit Coverage
- Description: Expanded audit logging beyond team-management actions into core platform mutations so the new Audit page now captures main operations, finance, and services activity. Property, unit, tenant, lease, payment, expense, and maintenance create/update/delete-style flows now emit non-blocking operator audit events with entity references and contextual metadata.
- Impact: Added shared audit helper `apps/web-manager/src/api/audit-log.ts`; updated `apps/web-manager/src/api/payments/payment.ts`, `apps/web-manager/src/api/expenses/expense.ts`, `apps/web-manager/src/api/maintenance/maintenance-request.ts`, `apps/web-manager/src/api/properties/create-property.ts`, `apps/web-manager/src/api/tenants/create-tenant.ts`, `apps/web-manager/src/api/leases/lease.ts`, and `apps/web-manager/src/api/units/create-unit.ts`; updated `apps/web-manager/src/api/tenants/create-tenant.test.ts` to match the current tenant payload contract.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager exec vitest run src/api/properties/create-property.test.ts src/api/tenants/create-tenant.test.ts src/api/leases/lease.test.ts 'src/app/api/payments/[id]/route.test.ts' src/app/api/organizations/members/route.test.ts src/app/api/organization/route.test.ts` ✓.

## 2026-04-18
- Change type: Web + Permissions + Team UX
- Description: Started the team-access redesign toward employee presets and section-scoped navigation. Team invite now ignores ownership capability (`canOwnProperties` forced to false), the team page now has an explicit read-only employee view (self info + team directory), preset labels were aligned to business-facing names (Property Manager, Accountant, Maintenance Technician, Admin), and dashboard sidebar sections are now permission-aware with a founding-manager-only Audit nav entry.
- Impact: Updated `packages/api-contracts/src/auth/memberships.validation.ts`, `apps/web-manager/src/components/team-management-panel.tsx`, `apps/web-manager/src/app/dashboard/team/page.tsx`, `apps/web-manager/src/components/sidebar.tsx`, `apps/web-manager/src/app/dashboard/layout.tsx`; added `apps/web-manager/src/app/dashboard/audit/page.tsx`; updated `apps/web-manager/src/app/api/organizations/members/route.test.ts`.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager exec vitest run src/app/api/organizations/members/route.test.ts` ✓.

## 2026-04-18
- Change type: Web + DB + Permissions + Audit
- Description: Added the first real audit backend and centralized dashboard section access enforcement. A new `audit_logs` table now stores team-management events (invite, resend, revoke, preset updates), the Audit page lists events by day for the founding manager only, and shared dashboard access resolution now gates direct route access across dashboard, operations, finances, services, and organization surfaces.
- Impact: Added migration `db/migrations/0037_init_audit_logs.sql`; added audit repository in `packages/data-access/src/audit/*` and exports/factory wiring in `packages/data-access/src/index.ts` + `apps/web-manager/src/app/api/shared.ts`; updated `apps/web-manager/src/api/organizations/team-members.ts` to write non-blocking audit events; added shared access helper `apps/web-manager/src/lib/dashboard-access.ts`; updated dashboard routes across operations/finances/services/organization to use centralized section guards; updated `apps/web-manager/src/app/dashboard/audit/page.tsx` to read real audit data.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager exec vitest run src/app/api/organizations/members/route.test.ts src/app/api/organization/route.test.ts src/app/dashboard/layout.test.tsx` ✓.

## 2026-04-18
- Change type: API + Data-access + Payments/Invoices
- Description: Switched paid-invoice email delivery from queued `auto_on_paid` jobs to immediate send in the mark-paid payment flow; invoice email status is now updated directly to `sent` or `failed` after delivery attempt.
- Impact: Updated `apps/web-manager/src/api/payments/payment.ts` (direct send path + deps), `apps/web-manager/src/app/api/payments/[id]/route.ts` (email sender/tenant/org deps wiring), `packages/data-access/src/invoices/postgres-invoice.repository.ts` (removed auto queue insert from `syncInvoiceForPaidPayment`, added `markInvoiceEmailSent/markInvoiceEmailFailed`), and `packages/data-access/src/invoices/invoice-record.types.ts` (contract updates).
- Tests: `pnpm -C apps/web-manager typecheck` ✓; `pnpm -C apps/web-manager test -- 'src/app/api/payments/[id]/route.test.ts'` ran and surfaced 1 unrelated existing failure in `src/api/tenants/create-tenant.test.ts`.

## 2026-04-18
- Change type: API + Frontend + Contracts + Data-access
- Description: Removed invoice email queue remnants from runtime paths and UI: send/resend queue actions, queue parser/types, queue processor route, and invoice detail email-job history panel are now removed.
- Impact: Updated `apps/web-manager/src/components/invoice-management-panel.tsx` (removed send/resend buttons and email-job history section), `apps/web-manager/src/api/invoices/invoice.ts` + `apps/web-manager/src/app/api/invoices/[id]/route.ts` + `apps/web-manager/src/api/index.ts` (removed queue action/service/export), `packages/api-contracts/src/invoices/*` + `packages/api-contracts/src/index.ts` (removed queue contracts/parser and `emailJobs` from detail output), `packages/data-access/src/invoices/*` + `packages/data-access/src/index.ts` (removed queue interfaces/methods and invoice-detail emailJobs payload), and deleted `apps/web-manager/src/app/api/internal/invoices/process-email-jobs/route.ts`.
- Tests: `pnpm -C apps/web-manager typecheck` ✓; `pnpm -C apps/web-manager exec vitest run src/api/invoices/invoice.test.ts 'src/app/api/payments/[id]/route.test.ts'` ✓.

## 2026-04-16
- Change type: Infra + Invoicing
- Description: Added a deployment cron for invoice email job processing so queued invoice emails are periodically claimed and sent.
- Impact: Updated `apps/web-manager/vercel.json` to schedule `/api/internal/invoices/process-email-jobs` every 10 minutes; existing queue processor route and Resend envs remain unchanged.
- Tests: not run (deployment scheduler config only).

## 2026-04-17
- Change type: Infra
- Description: Removed unsupported 10-minute invoice email cron from Vercel config to restore deployability on Hobby plan. Invoice emails remain queued for background processing; process route still available for manual/future async triggers.
- Impact: Removed `/api/internal/invoices/process-email-jobs` cron from `apps/web-manager/vercel.json` (Hobby max once-daily). Monthly recurring payment cron unchanged. Invoice queue system unchanged for now.
- Tests: not run (Vercel config only).

## 2026-04-16
- Change type: Frontend + Payments/Invoices UX
- Description: Added effective client-side filters to manager payments and invoices workspaces, including text search, entity/status selectors, and due-date range filtering (`du` / `au`) to display records within a specific period.
- Impact: Updated `apps/web-manager/src/components/payment-management-panel.tsx` with filters for search, lease, payment type, status chips, and due-date range; updated `apps/web-manager/src/components/invoice-management-panel.tsx` with filters for search, lease, invoice status, email status, and due-date range, with summaries now reflecting the filtered dataset.
- Tests: `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-16
- Change type: Frontend + Payments UX
- Description: Replaced payments-page inline mark-paid loading with the shared full-screen centered material-wave overlay for both payment registration and mark-paid mutations.
- Impact: Updated `apps/web-manager/src/components/payment-management-panel.tsx` to drive a single full-screen `UniversalLoadingState` overlay from create-payment and mark-paid busy state and removed the inline `...` action label.
- Tests: `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-16
- Change type: Full-stack + Invoicing Follow-up
- Description: Added invoice void flow, detail drawer UX with retry/application history, and action routing for send/resend/void from invoice detail.
- Impact: Extended invoice contracts with void input/output in `packages/api-contracts/src/invoices/*`; added `voidInvoice` repository behavior with credit adjustment in `packages/data-access/src/invoices/postgres-invoice.repository.ts`; added invoice service `voidInvoice` in `apps/web-manager/src/api/invoices/invoice.ts`; updated `apps/web-manager/src/app/api/invoices/[id]/route.ts` PATCH action dispatch (`send|resend|void`); upgraded `apps/web-manager/src/components/invoice-management-panel.tsx` with right-side detail panel, retry history display, payment applications list, and void reason workflow + warning.
- Tests: `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-16
- Change type: Full-stack + Invoicing Foundation
- Description: Implemented first invoicing slice with lease-period invoices, payment-to-invoice synchronization (issued/partial/paid), overpayment credit tracking, async email queue with retry states, and manager invoices workspace.
- Impact: Added migration `db/migrations/0036_init_invoices.sql` (`invoices`, `invoice_payment_applications`, `lease_credit_balances`, `invoice_email_jobs`); added domain `packages/domain/src/entities/invoice.types.ts`; added API contracts `packages/api-contracts/src/invoices/invoice.types.ts` + `invoice.validation.ts`; added data-access invoice repository in `packages/data-access/src/invoices/*`; wired invoice repo factories in `packages/data-access/src/index.ts` + `apps/web-manager/src/app/api/shared.ts`; extended mark-paid service flow in `apps/web-manager/src/api/payments/payment.ts` + `apps/web-manager/src/app/api/payments/[id]/route.ts` to sync invoices/credits and auto-queue paid-email jobs; added invoice APIs `apps/web-manager/src/api/invoices/invoice.ts`, routes `apps/web-manager/src/app/api/invoices/route.ts`, `apps/web-manager/src/app/api/invoices/[id]/route.ts`; added async job processor route `apps/web-manager/src/app/api/internal/invoices/process-email-jobs/route.ts`; added manager UI `apps/web-manager/src/app/dashboard/invoices/page.tsx`, `apps/web-manager/src/app/dashboard/invoices/loading.tsx`, `apps/web-manager/src/components/invoice-management-panel.tsx`; added sidebar entry in `apps/web-manager/src/components/sidebar.tsx`.
- Tests: `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-16
- Change type: Frontend + Expenses UX
- Description: Replaced inline expense-entry panel with a popup form to reduce page crowding; form now opens from add-expense CTA and auto-opens in edit mode from ledger actions.
- Impact: Updated `apps/web-manager/src/components/expense-create-form.tsx` with `displayMode` (`inline`|`modal`) and modal open/close flow; updated `apps/web-manager/src/app/dashboard/expenses/page.tsx` to mount the form as a modal trigger in the header and remove inline two-column form layout.
- Tests: `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-16
- Change type: Frontend + UX Loading Behavior
- Description: Switched dashboard documents route initial load to skeleton and centralized side-operation loading into a full-screen material-wave overlay.
- Impact: Updated `apps/web-manager/src/app/dashboard/documents/loading.tsx` to use `TableSkeleton`; updated `apps/web-manager/src/components/documents-workspace-panel.tsx` to show a fixed overlay `UniversalLoadingState` for upload/delete/template-save/email-send mutations and removed duplicate inline busy labels.
- Tests: `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-16
- Change type: Frontend + Lease UX Cleanup
- Description: Removed duplicate in-page lease email actions from lease detail; draft-email send and activation resend now live only in the dedicated lease emails workspace.
- Impact: Updated `apps/web-manager/src/app/dashboard/leases/[id]/lease-detail-client.tsx` to remove duplicate send/resend sections and related local state/handlers; updated `apps/web-manager/src/app/dashboard/leases/[id]/page.tsx` to drop now-unused selected-document prop wiring.
- Tests: `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-16
- Change type: Frontend + Lease Workflow Bugfix
- Description: Fixed lease detail runtime crash after saving lease draft where selectedDocumentIds was undefined and UI evaluated selectedDocumentIds.length.
- Impact: Updated `apps/web-manager/src/app/dashboard/leases/[id]/page.tsx` to pass `initialSelectedDocumentIds` derived from lease-attached documents; added defensive fallback in `apps/web-manager/src/app/dashboard/leases/[id]/lease-detail-client.tsx` to default to an empty array.
- Tests: `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-16
- Change type: Frontend + Email Workflow
- Description: Added a dedicated lease email workspace page and linked it from the lease action menu for draft-email sending with document selection and activation-email resend.
- Impact: Added `apps/web-manager/src/app/dashboard/leases/[id]/emails/page.tsx` and `apps/web-manager/src/app/dashboard/leases/[id]/emails/lease-email-workspace-client.tsx` (searchable/scrollable document selection UI for large file sets, send draft email action, resend activation action); updated `apps/web-manager/src/app/dashboard/leases/[id]/lease-detail-client.tsx` action menu with `Envoyer l'email du brouillon` entry and per-action status gating.
- Tests: `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-16
- Change type: Frontend + Workflow Guard
- Description: Added lease detail action menu (Move out + Ajouter un document), wired document upload popup trigger from menu, and restricted move-out actions/pages to active leases only.
- Impact: Updated `apps/web-manager/src/app/dashboard/leases/[id]/lease-detail-client.tsx` (new `ActionMenu` actions, active-only gating, external document upload trigger), updated `apps/web-manager/src/components/action-menu.tsx` (disabled links no longer navigate), updated `apps/web-manager/src/components/contextual-document-panel.tsx` (new external upload open signal), and updated `apps/web-manager/src/app/dashboard/leases/[id]/move-out/page.tsx` (server-side active lease guard).
- Tests: `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-16
- Change type: Frontend + Navigation
- Description: Moved lease move-out workflow to a dedicated page and added explicit navigation from lease detail.
- Impact: Added `apps/web-manager/src/app/dashboard/leases/[id]/move-out/page.tsx` and `apps/web-manager/src/app/dashboard/leases/[id]/move-out/move-out-flow-client.tsx`; updated `apps/web-manager/src/app/dashboard/leases/[id]/lease-detail-client.tsx` with a `Gérer le move-out` button linking to `/dashboard/leases/[id]/move-out` and disabled inline move-out rendering in lease detail.
- Tests: `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-16
- Change type: API + Frontend + Controls
- Description: Added move-out reconciliation controls to detect closure integrity issues and snapshot/live drift, with a dedicated endpoint and lease-detail visibility.
- Impact: Extended `apps/web-manager/src/api/leases/move-out.ts` with `buildMoveOutReconciliation` (blocking/warning/drift checks, closed snapshot integrity checks, closure event checks), added route `apps/web-manager/src/app/api/leases/[id]/move-out/reconciliation/route.ts` and tests `apps/web-manager/src/app/api/leases/[id]/move-out/reconciliation/route.test.ts`, and updated `apps/web-manager/src/app/dashboard/leases/[id]/lease-detail-client.tsx` to fetch/render reconciliation anomalies and refresh them after save/close actions.
- Tests: `pnpm -C apps/web-manager test -- 'src/app/api/leases/[id]/move-out/reconciliation/route.test.ts' 'src/app/api/leases/[id]/move-out/close/route.test.ts' 'src/app/api/leases/[id]/move-out/inspection/route.test.ts'` ✓, `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-16
- Change type: API + Frontend + Domain
- Description: Added move-out closure workflow with immutable snapshot finalization, ledger-bound closure id input, and lease-detail close action wiring.
- Impact: Extended move-out contracts/validation in `packages/api-contracts/src/leases/move-out.types.ts` and `packages/api-contracts/src/leases/move-out.validation.ts` (close input/output parser + exports), extended tenant-lease repository contract and postgres implementation with `closeMoveOut` in `packages/data-access/src/leases/tenant-lease-record.types.ts` and `packages/data-access/src/leases/postgres-tenant-lease.repository.ts`, added `closeLeaseMoveOut` service logic with snapshot hash in `apps/web-manager/src/api/leases/move-out.ts`, added close route `apps/web-manager/src/app/api/leases/[id]/move-out/close/route.ts`, wired close controls in `apps/web-manager/src/app/dashboard/leases/[id]/lease-detail-client.tsx`, and updated strict test mocks in `apps/web-manager/src/api/leases/lease.test.ts` and `apps/web-manager/src/api/tenants/create-tenant.test.ts`.
- Tests: `pnpm -C apps/web-manager exec vitest run 'src/app/api/leases/[id]/move-out/close/route.test.ts'` ✓, `pnpm -C apps/web-manager exec vitest run 'src/app/api/leases/[id]/move-out/inspection/route.test.ts'` ✓, `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-16
- Change type: API + Frontend + Tests
- Description: Completed move-out inspection workflow wiring and replaced lease-detail direct termination flow with move-out draft/confirmation + inspection save actions powered by the dedicated move-out endpoints.
- Impact: Updated `apps/web-manager/src/lib/api-client.ts` with `getWithAuth`; rebuilt `apps/web-manager/src/app/dashboard/leases/[id]/lease-detail-client.tsx` to load/save move-out and inspection state through `/api/leases/[id]/move-out` and `/api/leases/[id]/move-out/inspection`; added route tests in `apps/web-manager/src/app/api/leases/[id]/move-out/inspection/route.test.ts` covering auth failure, payload validation, and success.
- Tests: `pnpm -C apps/web-manager exec vitest run 'src/app/api/leases/[id]/move-out/inspection/route.test.ts'` ✓, `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-16
- Change type: Backend + Lease Workflow
- Description: Added dedicated move-out inspection persistence with structured checklist items, photo document references, service handling, and a lease-scoped inspection API endpoint.
- Impact: Updated `packages/domain/src/entities/move-out.types.ts` and `packages/domain/src/index.ts` to expose typed inspection checklist items; extended `packages/api-contracts/src/leases/move-out.types.ts`, `packages/api-contracts/src/leases/move-out.validation.ts`, and `packages/api-contracts/src/index.ts` with inspection input/output parsing; extended `packages/data-access/src/leases/tenant-lease-record.types.ts`, `packages/data-access/src/leases/postgres-tenant-lease.repository.ts`, and `packages/data-access/src/index.ts` with inspection upsert support; updated `apps/web-manager/src/api/leases/move-out.ts`; added `apps/web-manager/src/app/api/leases/[id]/move-out/inspection/route.ts`; updated strict repository mocks in `apps/web-manager/src/api/leases/lease.test.ts` and `apps/web-manager/src/api/tenants/create-tenant.test.ts`.
- Tests: `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-16
- Change type: Backend + Lease Workflow
- Description: Implemented the first move-out backend domain slice with shared types/contracts, repository support, settlement preview logic, and a dedicated lease move-out API route for reading and upserting move-out drafts/confirmed records plus manual charges.
- Impact: Added `packages/domain/src/entities/move-out.types.ts`; added `packages/api-contracts/src/leases/move-out.types.ts` and `packages/api-contracts/src/leases/move-out.validation.ts`; exported them from `packages/domain/src/index.ts` and `packages/api-contracts/src/index.ts`; extended `packages/data-access/src/leases/tenant-lease-record.types.ts`, `packages/data-access/src/leases/postgres-tenant-lease.repository.ts`, and `packages/data-access/src/index.ts` with move-out aggregate methods; added `apps/web-manager/src/api/leases/move-out.ts` and `apps/web-manager/src/app/api/leases/[id]/move-out/route.ts`; updated strict repository mocks in `apps/web-manager/src/api/leases/lease.test.ts` and `apps/web-manager/src/api/tenants/create-tenant.test.ts`.
- Tests: `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-16
- Change type: Web + Domain + Lease Billing
- Description: Added a shared monthly proration utility and wired move-in flows to auto-generate first-month prorated rent for monthly leases starting mid-month while shifting the first full recurring billing date to the next month.
- Impact: Added `packages/domain/src/proration/monthly-proration.types.ts` and `packages/domain/src/proration/calculate-monthly-proration.ts`, exported them from `packages/domain/src/index.ts`, updated `apps/web-manager/src/api/leases/lease.ts` to auto-create a one-time `prorated_rent` charge and normalize `paymentStartDate`/`dueDayOfMonth`, and updated `apps/web-manager/src/components/lease-move-in-form.tsx` to preview automatic proration and remove the manual prorated-rent entry path.
- Tests: `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-16
- Change type: DB + Finance Foundation
- Description: Added the initial finance-ledger and move-out schema foundation: ledger accounts, central category registry, ledger entries with DB-enforced posting rules, and core move-out tables with deterministic closure boundary fields and snapshot immutability guards.
- Impact: Added `db/migrations/0035_finance_ledger_and_move_out_foundation.sql` creating `finance_ledger_accounts`, `finance_ledger_categories`, `finance_ledger_entries`, `move_outs`, `move_out_charges`, and `move_out_inspections`, plus validation/update triggers for ledger posting rules, child org consistency, and closed move-out snapshot immutability.
- Tests: not run (schema migration added to repo; not applied in a database during this slice).

## 2026-04-16
- Change type: Web + Reporting + Finance Controls
- Description: Started finance-control implementation by enforcing operational revenue aggregation to exclude deposits, surfacing deposits as explicit liability totals in reporting surfaces, and adding a canonical finance controls context document.
- Impact: Updated `apps/web-manager/src/lib/finance-reporting.types.ts` and `apps/web-manager/src/lib/finance-reporting.ts` (deposit liability totals + operational revenue-only ledger aggregation), updated `apps/web-manager/src/app/dashboard/revenues/page.tsx`, `apps/web-manager/src/app/dashboard/reports/page.tsx`, and `apps/web-manager/src/app/reports/finance/print/page.tsx` to display deposits separately from revenues, added `docs/context/finance-controls.md`, and registered it in `project-context.md`.
- Tests: `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-16
- Change type: Web + Frontend + UX
- Description: Updated lease detail activation-email resend UX: button is now unavailable before lease finalization/activation and moved below the move-in finalization area.
- Impact: Updated `apps/web-manager/src/app/dashboard/leases/[id]/lease-detail-client.tsx` so resend is enabled only when lease status is `active`; added pending-state helper text; repositioned the "Accès locataire" block below the finalization section.
- Tests: `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-16
- Change type: Web + Frontend + UX
- Description: Restored direct navigation to lease detail by clicking a lease row in the leases table.
- Impact: Updated `apps/web-manager/src/components/lease-management-panel.tsx` so each row opens `/dashboard/leases/[id]` on click/Enter/Space (keyboard accessible), while preserving tenant-name link behavior.
- Tests: `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-16
- Change type: Web + Frontend + UX
- Description: Replaced inline loading labels with full-screen centered material-wave overlays for lease draft registration and lease finalization/activation flows.
- Impact: Updated `apps/web-manager/src/components/lease-move-in-form.tsx` to show `UniversalLoadingState` overlay during draft save (`busy`) and updated `apps/web-manager/src/app/dashboard/leases/[id]/lease-detail-client.tsx` to show the same overlay during finalization (`finalizing`).
- Tests: `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-15
- Change type: Web + Access Scope Bugfix
- Description: Fixed tenant detail page false "Locataire introuvable" for newly created tenants without leases.
- Impact: Updated [apps/web-manager/src/app/dashboard/tenants/[id]/page.tsx](apps/web-manager/src/app/dashboard/tenants/[id]/page.tsx) to align with API access rule: tenant is visible if in scoped tenant IDs OR if the tenant has no organization lease yet.
- Tests: `pnpm -C apps/web-manager typecheck` ✓.

## 2026-05-01
- Change type: Full-stack (DB + domain + api-contracts + data-access + web-manager)
- Description: Unified tenant profile and listing application fields across all three surfaces (tenant create, tenant detail/edit, public listing application form). Added 4 new DB columns to `tenants` (employment_status, job_title, monthly_income, number_of_occupants) and 4 to `listing_applications` (date_of_birth, employment_status, job_title, number_of_occupants). Migration: `db/migrations/0034_tenant_and_application_extended_fields.sql` (must be applied to DB). The "convert application → tenant" route (`/api/applications/[id]/convert`) now copies employment_status, job_title, numberOfOccupants from the application into the new tenant automatically.
- Impact: `db/migrations/0034_...sql`; `packages/domain` (tenant.types, listing-application.types); `packages/api-contracts` (tenant-lease.types/validation, listing.types/validation); `packages/data-access` (tenant-lease-record.types, listing-record.types, postgres-tenant-lease.repository, postgres-listing.repository); `apps/web-manager` (tenant-management.types, create-tenant service, tenants/[id] PATCH route, applications/[id]/convert route, tenant-create-form, tenant-detail-client, public-listing-application-form).
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓.

## 2026-04-15
- Change type: Web + Frontend + UX
- Description: Added structured listings filters, restored explicit listing save/publish actions, and aligned listing detail route loading to platform skeletons.
- Impact: Updated `apps/web-manager/src/components/listing-management-panel.tsx` listings tab with properties-style filter controls (search, status, city, property); updated `apps/web-manager/src/components/listing-editor-form.tsx` with `Save edits` and `Publish listing` actions plus full-screen `UniversalLoadingState` overlay during save/publish; updated `apps/web-manager/src/app/dashboard/listings/[unitid]/loading.tsx` to use `TableSkeleton` instead of the universal loader.
- Tests: `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-15
- Change type: Web + Frontend + UX
- Description: Switched owner creation loading on `/dashboard/clients/add` from inline button text to a full-screen centered material-wave overlay.
- Impact: Updated `apps/web-manager/src/components/owner-client-create-panel.tsx` to render `UniversalLoadingState` in a fixed overlay when submit is in-flight and removed inline `Création...` button text.
- Tests: `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-15
- Change type: Web + Frontend + UX
- Description: Updated property/unit creation to use full-screen centered material-wave loading overlays and removed the unused actions button column from the portfolio properties table.
- Impact: Updated `apps/web-manager/src/components/property-create-form.tsx` and `apps/web-manager/src/components/unit-create-form.tsx` to render `UniversalLoadingState` in a fixed overlay during submit flows (no inline submit loading text); updated `apps/web-manager/src/components/property-management-panel.tsx` to remove the properties-table action menu column.
- Tests: `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-15
- Change type: Web + Frontend + UX
- Description: Rolled back unintended portfolio navigation loading overlay, removed inline owner-client creation from property add, and added explicit icon+label field guidance on property/unit add forms.
- Impact: Updated `apps/web-manager/src/components/property-management-panel.tsx` to remove route-navigation loading overlay hooks; updated `apps/web-manager/src/components/property-create-form.tsx` to keep owner selection only (no create-on-the-fly owner client) and add platform-style icons/labels to all main form fields; updated `apps/web-manager/src/components/unit-create-form.tsx` to add platform-style icons beside existing field labels.
- Tests: `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-15
- Change type: Web + Frontend + UX
- Description: Switched portfolio page action loading to a centered full-screen material-wave overlay so action-triggered navigation no longer relies on inline progress states.
- Impact: Updated `apps/web-manager/src/components/property-management-panel.tsx` to set a global action-busy state for portfolio CTAs, row navigation, inline links, and action-menu actions, then render `UniversalLoadingState` in a fixed overlay.
- Tests: `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-15
- Change type: Web + Frontend + Reporting
- Description: Upgraded manager dashboard `Vue d'ensemble` into a true operational overview with financial KPIs (revenus encaissés, dépenses, net, encours en retard), collection signal, pending receivables, urgent maintenance count, and quick report entrypoints.
- Impact: Updated `apps/web-manager/src/app/dashboard/page.tsx` to aggregate scoped payments/expenses via existing finance helpers, compute overdue/pending/payment-status summaries, and replace the previous generic stat-only grid with denser finance + operations sections.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-15
- Change type: Web + Frontend + Reporting
- Description: Added a compact 6-month trend strip in dashboard overview showing monthly revenus, dépenses, and net.
- Impact: Extended `apps/web-manager/src/app/dashboard/page.tsx` metrics aggregation with month buckets over scoped payments/expenses and rendered a horizontally scrollable 6-column strip in `Vue d'ensemble`.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-15
- Change type: Web + Frontend + Operations
- Description: Added overdue payment prioritization and a manager-focused daily digest to the dashboard overview for immediate execution.
- Impact: Updated `apps/web-manager/src/app/dashboard/page.tsx` with overdue table rows (locataire, unité, montant, jours de retard) plus digest indicators/actions for urgent maintenance, overdue payments, and leases ending within 30 days.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-15
- Change type: Web + Frontend + Workflow
- Description: Fixed task creation related-entity selectors to include both owned and managed portfolio data, removed `Prendre en charge` action from task cards, and switched task mutations to centered material-wave loading overlay.
- Impact: Updated `apps/web-manager/src/lib/dashboard-workflow.ts` to build task related options from merged owned+managed properties/units/leases/tenants; updated `apps/web-manager/src/components/dashboard-tasks-panel.tsx` to remove in-progress takeover CTA and show full-screen `UniversalLoadingState` during task create/update/delete.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-15
- Change type: Web + Backend + Scope Cleanup
- Description: Started removing legacy `owned/managed` runtime filtering by unifying core scoped-portfolio reads to one accessible portfolio set.
- Impact: Updated `apps/web-manager/src/lib/operator-scope-portfolio.ts` to stop applying operator-scope filter and load properties with units for the full organization-accessible set; aligned `apps/web-manager/src/lib/dashboard-workflow.ts`, `apps/web-manager/src/app/dashboard/page.tsx`, and `apps/web-manager/src/app/dashboard/messages/page.tsx` to use the unified dataset without legacy scope filtering.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-15
- Change type: Web + API + Scope Cleanup
- Description: Continued legacy scope removal by dropping `managementContext/currentScope` filtering from key listing/unit/move-in/property endpoints and simplifying operator-context to read-only experience metadata.
- Impact: Updated `apps/web-manager/src/app/dashboard/listings/page.tsx`, `apps/web-manager/src/app/dashboard/listings/[unitId]/page.tsx`, `apps/web-manager/src/app/dashboard/units/add/page.tsx`, `apps/web-manager/src/app/dashboard/leases/move-in/page.tsx`, `apps/web-manager/src/app/api/properties/with-units/route.ts`, `apps/web-manager/src/app/api/properties/[id]/route.ts`, `apps/web-manager/src/lib/operator-context.ts`, `apps/web-manager/src/lib/operator-context.types.ts`, `apps/web-manager/src/app/api/operator-context/route.ts`, `apps/web-manager/src/app/api/operator-context/route.test.ts`, and `apps/web-manager/src/components/operator-scope-switcher.tsx`.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-15
- Change type: Web + Frontend + UX
- Description: Switched calendar tab action loading (create, update, delete) to the centered full-screen material-wave overlay.
- Impact: Updated `apps/web-manager/src/components/dashboard-calendar.tsx` to render a global busy overlay using `UniversalLoadingState` and removed inline mutation-specific busy labels.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-13
- Change type: Web + Owner Portal + Quality
- Description: Promoted `web-owner` from read-only preview toward production shape by adding owner statement CSV export (`/api/reports/export`), richer report summaries/detail tables, and French copy normalization; then stabilized quality gate by aligning outdated API tests with current invite/property-owner assignment behavior.
- Impact: Added `apps/web-owner/src/lib/owner-reporting.ts` and `apps/web-owner/src/app/api/reports/export/route.ts`; updated owner reports/dashboard/properties pages and manager dashboard mixed-language subtitle; updated `apps/web-manager` tests `src/app/api/organizations/members/route.test.ts` and `src/app/api/properties/[id]/client/route.test.ts`.
- Tests: `pnpm -C apps/web-owner typecheck` ✓, `pnpm -C apps/web-owner build` ✓, `pnpm -C apps/web-manager test -- 'src/app/api/organizations/members/route.test.ts' 'src/app/api/properties/[id]/client/route.test.ts'` ✓, `pnpm lint && pnpm typecheck && pnpm test && pnpm build` ✓.

## 2026-04-14
- Change type: Web + Owner Portal + Auth
- Description: Fixed owner-portal redirect loop (`/owner-portal/dashboard` <-> `/owner-portal/login`) by requiring active `owner_portal_accesses` in middleware before auto-redirecting authenticated users to owner dashboard.
- Impact: Updated `apps/web-manager/src/middleware.ts` owner-portal guards so `/owner-portal/invite` is always public, `/owner-portal/login` redirects only for users with active owner access, and `/owner-portal/dashboard*` now enforces both auth and owner access.
- Tests: `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-14
- Change type: Web + Owner Portal + Frontend
- Description: Restructured owner portal dashboard shell with a dedicated sidebar navigation and tightened page separation so overview stays on dashboard while properties/payments/reports remain in dedicated pages.
- Impact: Added `apps/web-manager/src/components/owner-portal/sidebar.tsx`; updated `apps/web-manager/src/app/owner-portal/dashboard/layout.tsx` to a two-column sidebar + content shell; simplified `apps/web-manager/src/app/owner-portal/dashboard/page.tsx` with route-focused quick access blocks.
- Tests: `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-14
- Change type: Web + Auth + Routing
- Description: Fixed login redirect mismatch where authenticated owner-only users hitting `/login` were sent to `/account-type`; middleware now prioritizes redirects by access type.
- Impact: Updated `apps/web-manager/src/middleware.ts` so `/login` and `/signup` redirect order is: manager memberships -> `/dashboard`, owner portal access -> `/owner-portal/dashboard`, otherwise -> `/account-type`.
- Tests: `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-14
- Change type: Web + Cleanup
- Description: Removed deprecated standalone owner app after owner portal migration to web-manager.
- Impact: Deleted `apps/web-owner`; updated workspace docs in `README.md` and `Learning/architecture-book/10-repo-map-and-boundaries.md`; regenerated `pnpm-lock.yaml` to remove stale workspace importer.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓, `pnpm build` ✓.

## 2026-04-14
- Change type: Web + Auth + Owner Portal
- Description: Completed general login handoff for owners by routing post-auth flow back through middleware instead of hardcoding manager dashboard navigation.
- Impact: Updated `apps/web-manager/src/app/login/page.tsx` to `router.replace('/login')` after successful sign-in so middleware picks the correct destination (`/dashboard` vs `/owner-portal/dashboard`); added owner-only redirect coverage in `apps/web-manager/src/middleware.test.ts`.
- Tests: `pnpm -C apps/web-manager test -- src/middleware.test.ts` ✓, `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-13
- Change type: Web + API + Data
- Description: Fixed client-assignment failure on property update caused by invalid SQL alias usage in repository RETURNING clauses (`p.<column>` without `FROM properties p`).
- Impact: Updated `packages/data-access/src/properties/postgres-organization-property-unit.repository.ts` to qualify returned ownership columns with `properties.<column>` for create/update property flows.
- Tests: `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager test -- 'src/app/api/properties/[id]/client/route.test.ts'` ✗ blocked by unrelated existing failures in `src/app/api/organizations/members/route.test.ts` and legacy expectation drift in `src/app/api/properties/[id]/client/route.test.ts`.

## 2026-04-13
- Change type: Web + Frontend + API
- Description: Reworked manager owner-client assignment flow into dedicated routes. Client detail now exposes an `Actions` menu with edit and assignment/invitation entrypoints, assignment moved to `/dashboard/clients/[id]/assign` with explicit assign/unassign tables plus owner invitation, and added `/dashboard/clients/[id]/edit` with full profile update form.
- Impact: Updated client detail and portfolio components; added `client-assignment-workspace` and `owner-client-edit-form`; added `PATCH /api/owners/[id]` route/service and repository `updateOwner` support in `packages/data-access`.
- Tests: `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager test -- 'src/app/api/owners/[id]/route.test.ts' 'src/api/properties/create-property.test.ts' 'src/api/units/create-unit.test.ts'` ✗ blocked by unrelated pre-existing failures in `src/app/api/organizations/members/route.test.ts` and `src/app/api/properties/[id]/client/route.test.ts`.

## 2026-04-11
- Change type: Web + API + Permissions
- Description: Started the team-permission hardening rollout by extending the permission contract with property access, updating default team-function seeds, adding a backfill migration for existing org functions, and enforcing team-function checks on property, tenant, document, and tenant-invitation operator flows.
- Impact: Updated `packages/api-contracts/src/permissions.types.ts`, migrations `0010_seed_default_team_functions.sql` and `0033_expand_team_function_permissions.sql`, property/tenant/document service modules and API routes in `apps/web-manager/src/api` and `apps/web-manager/src/app/api`, plus affected dashboard server call sites and route/unit tests.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager test -- 'src/api/properties/create-property.test.ts' 'src/api/tenants/create-tenant.test.ts' 'src/app/api/properties/route.test.ts' 'src/app/api/properties/[id]/route.test.ts' 'src/app/api/properties/[id]/client/route.test.ts' 'src/app/api/tenants/route.test.ts' 'src/app/api/tenants/[id]/route.test.ts' 'src/app/api/tenants/[id]/invite/route.test.ts'` ✓, `pnpm -C apps/web-manager lint` ✓, `rm -rf apps/web-manager/.next && pnpm -C apps/web-manager build` ✓.

## 2026-04-11
- Change type: Web + Frontend + Auth
- Description: Added a visible logout action to the manager organization settings page so operators can sign out directly from that workspace.
- Impact: Updated `apps/web-manager/src/app/dashboard/organization/page.tsx` and added `apps/web-manager/src/components/logout-button.tsx`.
- Tests: `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager test` ✓, `rm -rf apps/web-manager/.next && pnpm -C apps/web-manager build` ✓.

## 2026-04-11
- Change type: Web + Frontend
- Description: Hid the manager messaging workspace from the dashboard sidebar so the route remains unavailable from navigation while messaging is still withheld from users.
- Impact: Updated `apps/web-manager/src/components/sidebar.tsx` to remove the `Messages` nav entry from the Services section.
- Tests: `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-11
- Change type: Web + Frontend + API
- Description: Removed the obsolete manual recurring-charge generation flow from web-manager payments now that recurring invoice creation is handled by the automated internal billing job.
- Impact: Updated `apps/web-manager/src/components/payment-management-panel.tsx`, removed `/api/payments/generate`, deleted its route test, and pruned the unused payment-generation service/contracts in `apps/web-manager/src/api` and `packages/api-contracts`.
- Tests: `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager test` ✓, `rm -rf apps/web-manager/.next && pnpm -C apps/web-manager build` ✓.

## 2026-04-10
- Change type: Web + Frontend
- Description: Made tenant table rows navigate directly to the tenant detail like the existing cards, moved tenant detail actions into the shared overflow menu, opened tenant document upload from a portfolio-style modal, and removed the `Réinitialiser` action from the portfolio property filters.
- Impact: Updated `apps/web-manager/src/components/tenant-management-panel.tsx`, `apps/web-manager/src/app/dashboard/tenants/[id]/tenant-detail-client.tsx`, and `apps/web-manager/src/components/property-management-panel.tsx`.
- Tests: `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager test` ✓, `rm -rf apps/web-manager/.next && pnpm -C apps/web-manager build` blocked by unrelated missing routes `/api/applications/[id]` and `/api/auth/create-account` during Next page-data collection.

## 2026-04-10
- Change type: Web + Frontend
- Description: Added visible route and mutation loading feedback to the manager listings workspace without replacing the existing listings index skeleton. The listing editor detail route now has a loader, save/publish shows in-page progress during upload and navigation, and screening actions show row-level busy state.
- Impact: Added `apps/web-manager/src/app/dashboard/listings/[unitId]/loading.tsx`; updated `apps/web-manager/src/components/listing-editor-form.tsx` and `listing-management-panel.tsx`.
- Tests: pending.

## 2026-04-10
- Change type: Web + Performance + Architecture
- Description: Reduced dashboard navigation latency by removing cross-module badge-count queries from the shared dashboard layout, caching server-side session resolution per render, and loading sidebar badge counts asynchronously through a dedicated API route after the shell renders.
- Impact: Updated `apps/web-manager/src/app/dashboard/layout.tsx`, `apps/web-manager/src/components/sidebar.tsx`, and `apps/web-manager/src/lib/session.ts`; added `/api/sidebar/badge-counts` route and route tests.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager test -- src/app/api/sidebar/badge-counts/route.test.ts` ✓, `rm -rf apps/web-manager/.next && pnpm -C apps/web-manager build` ✓.

## 2026-04-10
- Change type: Web + Performance + Architecture
- Description: Flattened the main dashboard detail-page waterfalls by moving property, unit, tenant, maintenance, and lease detail routes to server-first loading. Each route now resolves its primary data before render and hands hydrated state to a client component for edits and mutations.
- Impact: Added server/client splits for `apps/web-manager/src/app/dashboard/properties/[id]`, `units/[id]`, `tenants/[id]`, `maintenance/[id]`, and `leases/[id]`; added shared dashboard session helper `apps/web-manager/src/app/dashboard/detail-page-access.ts`.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager test -- src/app/api/sidebar/badge-counts/route.test.ts src/app/dashboard/layout.test.tsx` ✓, `rm -rf apps/web-manager/.next && pnpm -C apps/web-manager build` ✓.

## 2026-04-10
- Change type: Web + Frontend
- Description: Flattened the web-manager unit detail layout after the initial redesign so the screen now uses section dividers, structured rows, and denser data presentation instead of stacking many decorative cards.
- Impact: Updated `apps/web-manager/src/app/dashboard/units/[id]/page.tsx` and captured the user's anti-card enterprise layout preference in memory.
- Tests: `pnpm -C apps/web-manager lint` ✓.

## 2026-04-10
- Change type: Web + Frontend
- Description: Reworked the web-manager unit detail page into a fuller read surface with property context, location, rent, deposit, bedrooms, bathrooms, surface, amenities, and features, and moved document upload behind an action-menu modal instead of mixing tenant/lease assignment into the unit screen.
- Impact: Updated `apps/web-manager/src/app/dashboard/units/[id]/page.tsx` and `apps/web-manager/src/components/contextual-document-panel.tsx`.
- Tests: `pnpm -C apps/web-manager lint` ✓.

## 2026-04-10
- Change type: Web + Frontend + Data
- Description: Fixed org-owned property owner display so portfolio filters and property views use the real organization name instead of the hardcoded `Organisation` fallback; also removed the generic owner-type suffix from the portfolio owner filter labels.
- Impact: Updated `packages/data-access/src/properties/postgres-organization-property-unit.repository.ts` and `apps/web-manager/src/components/property-management-panel.tsx`.
- Tests: `pnpm -C apps/web-manager lint` ✓.

## 2026-04-10
- Change type: Web + Frontend
- Description: Normalized owner-related manager UI copy to French on the portfolio, sidebar, owner workspace, owner detail, and invitation panel so visible labels no longer mix English `owner` strings into the French product surface.
- Impact: Updated `apps/web-manager/src/components/property-management-panel.tsx`, `sidebar.tsx`, `owner-invitation-panel.tsx`, `apps/web-manager/src/app/dashboard/layout.tsx`, `apps/web-manager/src/app/dashboard/clients/page.tsx`, and `apps/web-manager/src/app/dashboard/clients/[id]/page.tsx`.
- Tests: `pnpm -C apps/web-manager lint` ✓.

## 2026-04-10
- Change type: Web + Frontend
- Description: Refined the web-manager portfolio workspace by adding owner filtering on the properties tab, removing the dedicated owner/action table headers, and making property rows navigate directly to the property detail while keeping the overflow menu icon-only.
- Impact: Updated `apps/web-manager/src/components/property-management-panel.tsx` and `apps/web-manager/src/components/action-menu.tsx`.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager lint` ✓.

## 2026-04-10
- Change type: Web + Frontend
- Description: Applied a broader web-manager dashboard UX consistency pass using the cleaner portfolio/property pattern. Main list workspaces now use stronger hierarchy, summary cards, and direct primary navigation from rows/cards instead of hiding `Voir la fiche` in menus; dashboard sections missing route loaders now show the shared material-wave loading state or an existing table skeleton.
- Impact: Updated `apps/web-manager/src/components/property-management-panel.tsx`, `tenant-management-panel.tsx`, `lease-management-panel.tsx`, `maintenance-management-panel.tsx`, and `client-portfolio-table.tsx`; updated `apps/web-manager/src/app/dashboard/properties/[id]/page.tsx`; and added route `loading.tsx` files under clients, documents, expenses, listings, messages, organization, reports, revenues, and team.
- Tests: `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager test` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-10
- Change type: Web + Frontend
- Description: Reworked the web-manager owners workspace into the same cleaner admin hierarchy used on portfolio. The owners index now uses a structured header, KPI summary cards, and a table-based portfolio view, and owner creation moved behind a dedicated add route with a direct CTA.
- Impact: Updated `apps/web-manager/src/app/dashboard/clients/page.tsx`; added `apps/web-manager/src/app/dashboard/clients/add/page.tsx`; kept `apps/web-manager/src/components/owner-client-create-panel.tsx` as the creation surface behind the new route.
- Tests: `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager test` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-10
- Change type: Web + Auth + Owner Portal
- Description: Completed the first owner-portal read slice as a separate `web-owner` app. The invite acceptance flow was already in place; this pass finished the read-only dashboard surface by adding dedicated owner pages for properties, payments, and reports, and hardened the owner app TS config for workspace package resolution.
- Impact: Added `apps/web-owner/src/app/dashboard/properties/page.tsx`, `apps/web-owner/src/app/dashboard/payments/page.tsx`, and `apps/web-owner/src/app/dashboard/reports/page.tsx`; updated `apps/web-owner/tsconfig.json`; and cleaned up owner login/invite/dashboard shell styling warnings.
- Tests: Validation still blocked locally because `apps/web-owner` has no installed `node_modules` (`pnpm -C apps/web-owner typecheck` fails before compilation with `tsc: command not found`).

## 2026-04-10
- Change type: Web + API + DB + Documents
- Description: Expanded the owner workflow into a real owner profile flow. Owners can now store profile details (contact name, address, company toggle, company name, country, city, state, phone, profile picture), the owners list/detail screens show that richer profile context, and owner-specific documents are now supported through the shared documents pipeline.
- Impact: Added migration `0031_expand_owners_and_owner_documents.sql`; extended owner domain/contracts/data-access mapping and creation validation; rebuilt `apps/web-manager/src/components/owner-client-create-panel.tsx`; replaced the stale owner detail route at `apps/web-manager/src/app/dashboard/clients/[id]/page.tsx`; and added `owner` as a valid document attachment type across shared validation and web-manager document scope handling.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager test` ✓, `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-10
- Change type: Web + API + Data Model
- Description: Started the ownership-architecture cutover in web-manager. Introduced owner-first shared types/contracts, removed operator scope switching from the shell, unified portfolio reads across the app, and moved property creation onto explicit owner assignment while keeping repository SQL compatible with the current database schema.
- Impact: Added `packages/domain/src/entities/owner.types.ts`; updated shared property/domain/api/data-access shapes to expose `ownerId`, `ownerName`, and `ownerType`; removed dashboard scope switching in `apps/web-manager/src/app/dashboard/layout.tsx`; updated sidebar, properties, and owners surfaces; added migration draft `db/migrations/0030_unify_property_owners.sql`; and kept runtime compatibility by mapping the new owner model over existing `owner_clients` / `client_id` storage until the DB cutover is applied.
- Tests: `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager test` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-10
- Change type: Web + Frontend
- Description: Fixed managed-client creation in the property create flow and added a direct client creation entry point on the manager clients page.
- Impact: Updated `apps/web-manager/src/components/property-create-form.tsx` to consume the owner-client API response correctly so select options keep stable ids, added `apps/web-manager/src/components/owner-client-create-panel.tsx`, and wired it into `apps/web-manager/src/app/dashboard/clients/page.tsx`.
- Tests: `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager test` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-10
- Change type: Web + Frontend
- Description: Simplified the manager portfolio and property-detail surfaces again to prioritize functional tables and unclipped actions. Replaced the remaining inline property-page popup menus with the shared action menu so overlays close on outside click and no longer get trapped by parent containers.
- Impact: Updated `apps/web-manager/src/components/property-management-panel.tsx` and `apps/web-manager/src/app/dashboard/properties/[id]/page.tsx` to use `ActionMenu`, switched the affected table wrappers to horizontal-scroll containers instead of clipped card shells, and flattened some summary/header sections to a more operational admin layout.
- Tests: `pnpm --filter web-manager lint` ✓, `pnpm --filter web-manager typecheck` ✓, `pnpm --filter web-manager test` ✓, `pnpm --filter web-manager build` ✓ after clearing stale `.next` output.

## 2026-04-10
- Change type: Web + Frontend
- Description: Added a shared centered loading animation for web-manager using the provided material-wave JSON, and replaced text-only `Chargement...` fallbacks on detail and panel surfaces without touching existing skeleton-based route loaders.
- Impact: Added `apps/web-manager/src/components/material-wave-loading.json` and `apps/web-manager/src/components/universal-loading-state.tsx`; updated property, unit, lease, maintenance, tenant, documents, messaging, and team-invite loading fallbacks to use the shared loader.
- Tests: `pnpm --filter web-manager lint` ✓, `pnpm --filter web-manager typecheck` ✓, `pnpm --filter web-manager test` ✓, `pnpm --filter web-manager build` ✓.

## 2026-04-10
- Change type: Web + Frontend
- Description: Continued the enterprise UI cleanup across detail and management surfaces in web-manager. Rebuilt the unit detail page into the quieter admin pattern, redesigned the contextual documents panel into a cleaner table-based surface, and standardized three-dot action menus across unit, tenant, lease, maintenance, and client portfolio actions.
- Impact: Added shared `apps/web-manager/src/components/action-menu.tsx`; updated `apps/web-manager/src/app/dashboard/units/[id]/page.tsx`, `apps/web-manager/src/components/contextual-document-panel.tsx`, `apps/web-manager/src/components/tenant-management-panel.tsx`, `apps/web-manager/src/components/maintenance-management-panel.tsx`, `apps/web-manager/src/components/lease-management-panel.tsx`, and `apps/web-manager/src/components/client-portfolio-table.tsx` to align destructive and secondary actions with the cleaner admin interaction model.
- Tests: `pnpm --filter web-manager lint` ✓, `pnpm --filter web-manager typecheck` ✓, `pnpm --filter web-manager test` ✓, `pnpm --filter web-manager build` ✓.

## 2026-04-10
- Change type: Web + API + DB + Workflow
- Description: Built a first real tasks and calendar workflow system for web-manager. Added persisted manual tasks and manual calendar events, automatic system-task generation for open maintenance, overdue payments, and leases nearing expiry, plus a data-backed dashboard Tasks workspace and Calendar workspace that merge custom events with derived lease, rent, maintenance, and task reminders.
- Impact: Added migration `0029_init_tasks_and_calendar_events.sql`; expanded shared domain, API-contracts, and data-access with tasks/calendar repositories and validation; added `/api/tasks`, `/api/tasks/[id]`, `/api/calendar-events`, and `/api/calendar-events/[id]`; replaced dashboard Tasks placeholder and seeded Calendar with real workflow UI.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager build` ✓, `pnpm -C apps/web-manager test` ✓.

## 2026-04-10
- Change type: Web + Frontend
- Description: Redesigned the web-manager dashboard sidebar into a more enterprise operator shell. Replaced emoji navigation with a consistent inline icon set, added a French quick-context panel for current scope and role, introduced a user-controlled collapsed state, and scaffolded placeholder counters for operational modules.
- Impact: Updated the main dashboard shell styling in `apps/web-manager/src/app/dashboard/layout.tsx` and refreshed sidebar behavior/UI in `apps/web-manager/src/components/sidebar.tsx` to support the new navigation frame.
- Tests: `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager test` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-10
- Change type: Web + Frontend
- Description: Reworked the Portfolio landing view in web-manager into a more enterprise-style workspace. Added a structured page header with KPI cards, cleaner tab navigation, search and filter controls for properties and units, and more disciplined portfolio/unit tables with clearer operational hierarchy.
- Impact: Updated `apps/web-manager/src/components/property-management-panel.tsx` to shift the portfolio page from a basic tab/table layout into a simpler administrative shell aligned with the new sidebar direction.
- Tests: `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager test` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-09
- Change type: Web + API + DB + Reporting
- Description: Added optional unit-level applicability for expenses. Operators can now keep an expense at organization level, attach it to an entire property, or target a specific unit inside the selected property, with backend validation enforcing that the chosen unit belongs to the chosen scoped property.
- Impact: Added migration `0028_expenses_optional_unit.sql`; expanded expense domain/contracts/data-access shape with `unitId`; updated expense create/edit UI, route validation, scoped filtering, ledger display, CSV export, and printable finance report output.
- Tests: `pnpm lint` ✓, `pnpm test` ✓, `pnpm build` ✓.

## 2026-04-09
- Change type: Web + API + DB + Reporting
- Description: Extended the finance workspace with full expense maintenance and report exports. Expenses now support richer categories, vendor/payee metadata, edit/delete flows, and a new item route; reports now export CSV through an API route and expose a print-friendly PDF view without adding a PDF dependency.
- Impact: Added migration `0027_expand_expenses_metadata.sql`; expanded expense domain/contracts/data-access/app-service surfaces; added `/api/expenses/[id]`, `/api/reports/finance/export`, and `/reports/finance/print`; upgraded the expenses dashboard form and ledger actions.
- Tests: `pnpm lint` ✓, `pnpm test` ✓, `pnpm build` ✓.

## 2026-04-09
- Change type: Web + API + DB + Reporting
- Description: Completed the finance workspace by turning expenses into a real manual ledger instead of a placeholder. Added the `expenses` data model and API flow, wired the dashboard expenses page to list and create scoped expense records, and updated reports to subtract real expenses from paid-payment revenue for live net-income reporting.
- Impact: Added migration `0026_init_expenses.sql`, new shared expense domain/contracts/data-access surfaces, `/api/expenses`, a manual expense create form, and real expense-backed summaries on `/dashboard/expenses` and `/dashboard/reports`.
- Tests: `pnpm lint` ✓, `pnpm test` ✓, `pnpm build` ✓.

## 2026-04-09
- Change type: Web + Frontend + Reporting
- Description: Added three new finance routes in web-manager for revenues, expenses, and reports. Revenues and reports now compute real-time figures directly from paid lease payments with property/date filters and monthly breakdowns; the expenses page is introduced as the product shell with explicit zero-state because no expense ledger exists in the current data model.
- Impact: Added `/dashboard/revenues`, `/dashboard/expenses`, and `/dashboard/reports`; expanded finance navigation; introduced shared finance reporting helpers/components for filtered aggregation and monthly charts.
- Tests: `pnpm -C apps/web-manager typecheck` pending, `pnpm -C apps/web-manager lint` pending.

## 2026-04-09
- Change type: Web + API + DB + Email
- Description: Added editable organization details for managed-portfolio operators in web-manager. Organizations can now store optional logo/contact/signature metadata through a new dashboard organization settings page and `/api/organization`, the sidebar footer now links to that settings surface with organization identity instead of the raw email for manager/mixed operators, and tenant-facing invitations plus manager email/template rendering can use the stored organization details.
- Impact: Added migration `0025_organization_details.sql`; extended shared organization domain/data-access/contracts; added `/dashboard/organization`; updated sidebar footer behavior; expanded template placeholders and branded email wrapper behavior for tenant invitations and managed sends.
- Tests: `pnpm -C apps/web-manager test -- 'src/app/api/organization/route.test.ts' 'src/app/api/emails/send/route.test.ts' 'src/app/api/tenants/[id]/invite/route.test.ts'` ✓, `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-09
- Change type: Web + API + Permissions
- Description: Tightened the team-invite product rule so invited team members are always treated as internal staff, not hybrid owner/managers. The team invite parser now forces `canOwnProperties` to false regardless of client input, and the team dashboard no longer exposes the ownership-capability checkbox or related copy in the invite flow.
- Impact: New team-member invitations cannot grant owner-style scope. Invited personnel now join strictly as workers with application-role access only.
- Tests: `pnpm -C apps/web-manager test -- 'src/app/api/organizations/members/route.test.ts'` pending, `pnpm -C apps/web-manager typecheck` pending.

## 2026-04-09
- Change type: Web + API + Permissions
- Description: Completed the second-phase team access rollout in web-manager. The team page now loads and displays application-level roles from team functions, allows authorized operators to update member access profiles from the dashboard, exposes a lightweight team activity feed from invitation/member history, and extends team-management authority so landlord, founding property manager, and property managers with `manage_team` permission can manage invitations. Landlord-only assignment of the `ADMIN` function is now enforced both in backend logic and in the UI.
- Impact: Team access is now visibly modeled as application roles instead of raw DB roles, and team invitation authority is no longer limited to the founding owner path once an admin has been delegated. Added route coverage for `/api/organizations/members/[id]/functions` and expanded invite authority tests.
- Tests: `pnpm -C apps/web-manager test -- 'src/app/api/organizations/members/route.test.ts' 'src/app/api/organizations/members/[id]/functions/route.test.ts' 'src/app/api/organizations/invitations/[id]/route.test.ts' 'src/app/api/auth/team-invitations/validate/route.test.ts' 'src/app/api/auth/team-invitations/accept/route.test.ts'` ✓, `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-09
- Change type: Web + API + Onboarding
- Description: Reworked the manager team area into a first-phase account-owner and invitation workspace. Team invitation authority is now limited to the landlord or founding property manager, pending invites can be resent or revoked from the team page, and the public `/team-invite` flow now branches between new-account activation and existing-account login using the invited email instead of encouraging shared credentials.
- Impact: Team onboarding now matches the tenant-style email activation pattern more closely while keeping roles/permissions work deferred to phase 2. Added invitation action route at `/api/organizations/invitations/[id]` and extended invitation validation to expose whether the invited email already has an Hhousing account.
- Tests: `pnpm -C apps/web-manager test -- 'src/app/api/organizations/members/route.test.ts' 'src/app/api/auth/team-invitations/validate/route.test.ts' 'src/app/api/auth/team-invitations/accept/route.test.ts' 'src/app/api/organizations/invitations/[id]/route.test.ts'` pending.

## 2026-04-09
- Change type: Web + Infra + Payments
- Description: Removed the temporary recurring-payment test hooks from `/api/internal/payments/generate-recurring`. The endpoint now runs only in production shape: secret-protected GET, current UTC month only, all eligible orgs only.
- Impact: Monthly automatic charge generation stays active, but the ad hoc manual override path for arbitrary orgs/periods is gone after validation.
- Tests: `pnpm -C apps/web-manager test -- 'src/app/api/internal/payments/generate-recurring/route.test.ts'` ✓, `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-08
- Change type: Web + Mobile + Onboarding
- Description: Added a public tenant invite landing page at `/invite` on web-manager. The page now acts as the HTTPS entry for tenant activation links, tries to open the tenant app via `hhousing-tenant://accept-invite?token=...`, prioritizes the matching store CTA by device type, and falls back to App Store / Google Play download CTAs plus a manual reopen button. Also added associated-domain and Android app-link intent config in the Expo tenant app for `harakaproperty.com` and `www.harakaproperty.com`. Lease detail now exposes a `Renvoyer l'email d'activation` operator action that revokes the previous invite and sends a fresh activation email when the tenant still has no login.
- Impact: Tenant activation emails can now point to a real HTTPS page instead of a 404. Browser visitors get a device-aware download fallback, the mobile app is prepared to receive future verified app/universal links once domain association files are deployed with real signing metadata, operators can recover from missed activation emails without recreating the move-in, and the tenant app now falls back to `https://harakaproperty.com` when a local dev API host is unavailable.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager test -- 'src/app/api/leases/[id]/route.test.ts'` ✓, `pnpm -C apps/mobile-tenant typecheck` pending.

## 2026-04-08
- Change type: Web + API + Infra + Payments
- Description: Added automatic recurring charge generation for web-manager through a secret-protected internal route at `/api/internal/payments/generate-recurring`, plus a monthly Vercel cron entry. Extended the payment repository with org discovery so the job can run across all orgs that currently have active leases. The same route also supports a temporary manual test override via `period` and optional `organizationId` so monthly billing can be exercised immediately without waiting for the next calendar month.
- Impact: Recurring rent/charge generation is no longer limited to the manual `POST /api/payments/generate` operator action. Production automation now depends on `CRON_SECRET` being configured in the deployed web-manager environment.
- Tests: `pnpm -C apps/web-manager test -- 'src/app/api/internal/payments/generate-recurring/route.test.ts'` ✓, `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-08
- Change type: Web + API + DB + Documents
- Description: Corrected the documents/email workflow so central uploads are no longer forced onto a property, unit, tenant, or lease at upload time. Added migration `0024_documents_optional_attachment.sql`, made document attachments nullable through domain/contracts/data-access, updated document listing UIs to treat unattached files as `Bibliothèque générale`, and changed pending lease draft email sending so operators explicitly choose one or more library documents before sending.
- Impact: The documents area now works as a real reusable library first, while lease draft sending matches the intended workflow of selecting documents later from inside the draft instead of relying on lease-bound attachments.
- Tests: `pnpm -C apps/web-manager test -- 'src/app/api/leases/[id]/route.test.ts'` ✓, `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-08
- Change type: Web + API + DB + Documents
- Description: Rebuilt `/dashboard/documents` into a three-tab workspace for document library, email templates, and outbound sends. Added org-scoped custom email templates plus built-in lease/welcome/rules templates, added generic Resend email sending with direct document attachments from uploaded files, and changed pending lease draft sending so `Envoyer l'email du brouillon` now sends the real lease email with attached lease documents from the documents library.
- Impact: Operators can upload and label lease/property/unit/tenant documents from one place, create and edit reusable custom templates, compose/send emails with attached stored documents, and send pending lease drafts with the uploaded lease files instead of a placeholder message.
- Tests: `pnpm -C apps/web-manager test -- 'src/app/api/email-templates/route.test.ts' 'src/app/api/email-templates/[id]/route.test.ts' 'src/app/api/emails/send/route.test.ts' 'src/app/api/leases/[id]/route.test.ts'` ✓, `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-08
- Change type: Web + API + Frontend
- Description: Changed the draft move-in email workflow so saving a lease draft no longer sends mail automatically. Pending lease detail now exposes an explicit `Envoyer l'email du brouillon` action, backed by a new `send_draft_email` path on `PATCH /api/leases/[id]`.
- Impact: Operators can save move-ins as quiet drafts, revisit the pending lease later, and manually trigger the tenant-facing draft email only when the draft is ready.
- Tests: `pnpm -C apps/web-manager test -- src/api/leases/lease.test.ts 'src/app/api/leases/[id]/route.test.ts'` ✓, `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-08
- Change type: Web + API
- Description: Hardened draft move-in lease creation so notification email issues no longer fail `POST /api/leases`. Draft lease creation now succeeds even when the selected tenant has no email yet or local Resend configuration/email delivery is unavailable.
- Impact: `/dashboard/leases/move-in` no longer returns a 500 during draft save just because the non-critical draft email side effect cannot run in local/dev or for incomplete tenant records.
- Tests: `pnpm -C apps/web-manager test -- src/api/leases/lease.test.ts` ✓, `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager build` pending.

## 2026-04-08
- Change type: Web + Frontend
- Description: Replaced the dashboard calendar-tab placeholder with a real month-view calendar surface in web-manager. The new view adds month navigation, a six-week grid, a right-rail agenda, and seeded operational events derived from live dashboard metrics so the workspace is visually and structurally ready for later wiring to real lease, maintenance, and payment deadlines.
- Impact: `/dashboard?tab=calendar` is now a usable planning surface instead of an empty state, while staying dependency-free and aligned with the existing French-first dashboard shell.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager test` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-10
- Change type: Web + Frontend
- Description: Removed the unused screening-notes input from the manager listings screening workspace so application review only exposes status changes and tenant conversion.
- Impact: Updated `apps/web-manager/src/components/listing-management-panel.tsx` to drop the notes UI and stop sending note payloads from the client.
- Tests: `pnpm -C apps/web-manager typecheck` ✓.

## 2026-04-07
- Change type: Web + Frontend
- Description: Split the public marketplace out of the landing page into a dedicated public route at `/marketplace`. The landing page now shows only a compact preview of published homes plus a search form that redirects to the marketplace results page. Also replaced the simple landing-page `details` menus with richer hover/click dropdown panels and tightened the public marketing copy into French-first text.
- Impact: The homepage is now more clearly product-first, marketplace cards take less space, anonymous users can browse full listing search results on a separate public page, and navigation panels expose pricing / roles / features with more depth.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager test` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-07
- Change type: Web + Frontend
- Description: Redesigned the public homepage into a marketing-first landing page with a sticky header, dropdown navigation for pricing/use cases/features, auth CTAs, feature and pricing sections, FAQs, and a footer. The marketplace still lives on the same page but now sits lower with a more discreet search/filter bar and smaller listing cards.
- Impact: The root route now behaves like a true product landing page instead of a marketplace-first screen, while still exposing the public listings feed underneath the marketing content.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager test` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-07
- Change type: Web + Frontend
- Description: Made `/` the actual public landing page by removing the middleware redirect that forced anonymous visitors to `/login`. Added a reusable placeholder platform logo link on both auth pages so login and signup now provide a direct route back to the landing page.
- Impact: First-time visitors now land on the marketplace homepage instead of the login screen, while `/login` and `/signup` keep clear navigation back to the public entry point.
- Tests: pending.

## 2026-04-07
- Change type: Web + Frontend
- Description: Disabled the marketplace featured-listing promotion concept for now. Removed the `Highlight on marketplace home page` control from the listing editor, removed featured badges/sections from the marketplace UI, and now force listing saves to keep `isFeatured` false until paid promotion is implemented later.
- Impact: All published listings are treated equally in the current marketplace. The existing database field remains but is no longer active in the product flow.
- Tests: pending.

## 2026-04-07
- Change type: Web + Frontend
- Description: Replaced manual listing image URL entry with file-based uploads in the dedicated listing editor. Listing media now uses one uploaded cover image plus one-or-more uploaded gallery images, uploaded to Supabase Storage before saving the listing.
- Impact: Managers no longer paste media URLs by hand when publishing units. Listing saves now enforce required media at the client and contract layer.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager test` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-07
- Change type: Web + Frontend
- Description: Reworked the manager listings publish flow from an inline expander into a dedicated editor route at `/dashboard/listings/[unitId]`. The listings tab now stays compact and routes operators to a full-page listing editor instead of expanding cards in place. The editor removes the raw status dropdown and uses explicit actions for `Save as draft` and `Publish listing`, and renames the marketplace promotion toggle into clearer homepage-highlight wording.
- Impact: Publishing a unit is less cramped, the draft vs published intent is clearer, and the featured toggle now maps more directly to the marketplace homepage behavior.
- Tests: pending.

## 2026-04-07
- Change type: Web + API + DB + Marketplace
- Description: Added the public listings marketplace and the manager-side listings workspace on top of migration `0022_init_listings_and_applications.sql`. The web-manager home page now renders a public rental marketplace with search and filters for location, price, property type, and availability, highlights featured units, and links each published unit to a public detail page at `/listing/[id]` with share actions for WhatsApp, Facebook, and Instagram-style link copying. Added the manager workspace at `/dashboard/listings` with the requested three tabs: `Listings`, `Applications`, and `Screening`. Managers can publish or unpublish vacant units as listings, choose which fields are public, set marketing copy and media/contact overrides, review public applications, run manual screening, approve or reject, request more information, and convert approved applications into tenants.
- Impact: Property remains the internal source of truth while listing becomes a publish-state marketing layer over the same unit data. Applications are now stored as independent public intake records tied to listings, and approved applications can hand off directly into the existing lease move-in flow with tenant and unit context prefilled.
- Tests: `pnpm -C apps/web-manager typecheck` ✓, `pnpm -C apps/web-manager lint` ✓, `pnpm -C apps/web-manager build` ✓.

## 2026-04-07
- Change type: Web + API + DB + Auth
- Description: Reworked operator team onboarding into an invitation-first flow. Added migration `0021_team_member_invitations.sql` plus new shared domain/contracts/data-access support for pending operator invites. `POST /api/organizations/members` now invites by email instead of requiring an existing `userId`, sends a Resend-backed invite email, and no longer assigns team functions during invite. Added public validation/accept endpoints at `/api/auth/team-invitations/validate` and `/api/auth/team-invitations/accept`, plus a new `/team-invite` password-setup page that completes Supabase account creation/update and only then creates the organization membership. The team dashboard now shows active operator members without tenants and lists pending invitations separately.
- Impact: Team members no longer need to pre-exist in Supabase before being added. Membership creation is deferred until invite acceptance, tenants are removed from the operator team surface, and function assignment is decoupled from onboarding. New env support: `TEAM_MEMBER_INVITE_URL_BASE` for invite links.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (36 files / 102 tests), `pnpm -C apps/web-manager build` ✓.

## 2026-04-06
- Change type: Web + API + Frontend
- Description: Moved tenant invitation delivery from lease finalization to draft move-in creation. Lease creation now creates the invitation immediately and can send the activation email through a new Resend-backed mail adapter (`RESEND_API_KEY`, `RESEND_FROM_EMAIL`) using the tenant email captured in the move-in flow. Finalization now only activates the lease after signature metadata and paid initial charges are in place. Also redesigned the payments workspace to group records by tenant first, with one table row per tenant and a chronological charge ledger shown for the selected tenant.
- Impact: Tenants can receive their access email as soon as the draft move-in is created, matching the move-in form expectation. Managers now review payments as tenant dossiers instead of one flat row per charge, which keeps recurring and one-time charges readable over time.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (34 files / 101 tests), `pnpm -C apps/web-manager build` ✓.

## 2026-04-06
- Change type: Web + API + DB
- Description: Upgraded manual payment generation from rent-only to recurring-charge generation. Added migration `0020_recurring_charge_generation_alignment.sql` to align `lease_charge_templates.charge_type` with the current domain model and to key generated payment uniqueness by `lease_id + charge_period + source_lease_charge_template_id`. The Postgres payment repository now generates scheduled base rent rows from each active lease billing schedule and additional recurring payment rows from `lease_charge_templates` for monthly, quarterly, and annual recurring charges. Added route tests for `POST /api/payments/generate` and updated payments UI copy to reflect recurring charge generation instead of rent-only generation.
- Impact: Operators can manually generate the full recurring billing set for a period, including rent plus recurring fees configured on the lease, without creating duplicates for the same lease/template/period.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (34 files / 101 tests), `pnpm -C apps/web-manager build` ✓.

## 2026-04-06
- Change type: Web + Frontend
- Description: Refined the lease detail document workflow to make signed lease collection explicit during move-in finalization. The contextual document panel now supports lease-specific copy, preferred document highlighting, and default upload type configuration. Lease detail uses that to default uploads to `Contrat de bail` and show whether a signed lease file has already been attached.
- Impact: Operators now get a clearer manual-signature workflow on pending leases without changing the existing document backend or generic document panel behavior elsewhere.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (33 files / 98 tests), `pnpm -C apps/web-manager build` ✓.

## 2026-04-06
- Change type: Web + API + DB
- Description: Refactored the lease move-in flow into a draft-first workflow. New move-ins now save leases as `pending`, prefill rent/currency/email from the selected unit and tenant in the move-in form, and generate initial payment rows in `payments` for deposits, one-time fees, prorated rent, or first-month rent. Lease detail now exposes a finalize surface that captures signature metadata and only activates the lease once all initial charges are paid. Tenant invitation creation was removed from the renters list and moved into lease finalization.
- Impact: Unit occupancy now waits for lease activation instead of draft creation, operators can manage move-in onboarding from the lease detail page, and initial billing is tracked in the existing payments backbone instead of a parallel invoice model.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (33 files / 98 tests), `pnpm -C apps/web-manager build` ✓.

## 2026-04-06
- Change type: Web + Infra
- Description: Hardened detail pages against a Next.js dev/runtime vendor-chunk resolution failure involving Supabase browser dependencies from `ContextualDocumentPanel`. Switched the contextual document panel import on property, unit, lease, and tenant detail pages to `next/dynamic` with `ssr: false`, so the browser-only document/upload panel is no longer pulled into the server worker bundle.
- Impact: Detail pages such as `/dashboard/tenants/[id]` no longer depend on the missing `@supabase/auth-js` server vendor chunk during dev rendering.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (33 files / 96 tests), `pnpm -C apps/web-manager build` ✓.

## 2026-04-06
- Change type: Web + Frontend
- Description: Expanded `/dashboard/tenants` with a second display mode in cards alongside the existing table view. Tenant rows/cards now show a lease-status badge (`Avec bail` / `Sans bail`) based on whether the tenant currently has an `active` or `pending` lease, and the page now includes filters to show all tenants, only those with a lease, or only those without one.
- Impact: Operators can switch between dense table review and card browsing, and can quickly isolate unassigned renters who still need a move-in or lease setup.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (33 files / 96 tests), `pnpm -C apps/web-manager build` ✓.

## 2026-04-06
- Change type: Web + API + Frontend
- Description: Changed the renters page and `GET /api/tenants` to return all tenants created in the current organization, instead of filtering the list down to tenants attached to leases within the active owned/managed portfolio scope. Added a route test to lock that behavior.
- Impact: Newly created tenants now appear immediately on `/dashboard/tenants`, even before they have been moved into a unit or linked to a lease.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (33 files / 96 tests), `pnpm -C apps/web-manager build` ✓.

## 2026-04-06
- Change type: Web + API + Frontend
- Description: Fixed the tenant creation follow-up flow where `/dashboard/tenants/[id]` could show `Locataire introuvable` immediately after creating an unassigned tenant. The tenant detail API now allows org tenants that do not yet belong to any lease in the current scoped portfolio, while still rejecting tenants attached to out-of-scope leases. Also cleaned up the add-tenant form with explicit field labels and removed the manual photo URL input, keeping photo upload file-only.
- Impact: Newly created tenants can be opened and edited immediately after creation, and the add-tenant form is clearer and less error-prone.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (32 files / 95 tests), `pnpm -C apps/web-manager build` ✓.

## 2026-04-06
- Change type: Web + Frontend
- Description: Split `/dashboard` into three top-level tabs on the page itself: `Overview`, `Tasks`, and `Calendar`. The dashboard route now reads a `tab` search param server-side, keeps the existing metrics/cards on `Overview`, and renders empty placeholder states for `Tasks` and `Calendar` until those workspaces are implemented.
- Impact: Operators can navigate the dashboard as a multi-surface workspace without changing the existing overview metrics behavior.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (32 files / 94 tests), `pnpm -C apps/web-manager build` ✓.

## 2026-04-05
- Change type: Web + API + DB
- Description: Added a dedicated tenant onboarding page at `/dashboard/tenants/add` and a dedicated lease move-in workflow at `/dashboard/leases/move-in`. Added migration `0018_tenant_profiles_and_move_in.sql` to extend tenants with `date_of_birth` and `photo_url`, extend leases with term and billing metadata, and create `lease_charge_templates` for deposits and extra lease charges. Extended shared domain/contracts/data-access layers, updated tenant and lease services, moved tenants list UI to the same CTA-to-add-page pattern used for properties and units, and updated tenant detail edit/view to preserve the new profile fields.
- Impact: Operators can now create tenants through a focused add flow with DOB and photo support, then move a tenant into a property/unit from the leases area while capturing fixed vs month-to-month terms, billing schedule defaults, deposits, and other charges in one workflow.
- Notes: Invite-by-email is present as a placeholder in the move-in UI only; persisted lease charge templates and billing-frequency fields are not yet consumed by downstream payment generation or lease detail screens.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (32 files / 94 tests), `pnpm -C apps/web-manager build` ✓.

## 2026-04-05
- Change type: Web + Frontend
- Description: Moved unit creation out of the Portfolio `Unités` tab and into a dedicated `/dashboard/units/add` screen. Extracted the richer unit creation flow into `UnitCreateForm`, kept the multi-unit bulk-create behavior, and replaced the in-tab form with an add-unit CTA card plus the existing unit list/filter view.
- Impact: The portfolio units tab is now focused on browsing and filtering existing units, while unit creation gets its own dedicated screen with the full expanded form.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (31 files / 93 tests), `pnpm -C apps/web-manager build` ✓.

## 2026-04-05
- Change type: Web + Frontend
- Description: Upgraded the Portfolio `Unités` tab create form to match the richer property setup model. The in-tab unit form now captures rent, deposit, currency, bedrooms, bathrooms, surface, amenities, and features, and can create multiple units in one action for existing multi-unit properties by treating the entered unit number as a shared prefix. Shared amenity/feature option lists were extracted so the property-add and unit-add forms stay aligned.
- Impact: Operators can add realistic units to an existing property without falling back to the old thin unit form, and bulk unit creation is available directly from the units workspace for eligible multi-unit properties.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (31 files / 93 tests), `pnpm -C apps/web-manager build` ✓.

## 2026-04-05
- Change type: Web + API + DB
- Description: Added hard enforcement for single-unit properties so they cannot receive a second unit after creation. Added migration `0017_single_unit_max_one_unit.sql` with a `units` trigger that rejects inserts or property moves when the target property is `single_unit` and already has a unit. Also updated the unit-create service to return a clean validation error and filtered the Portfolio `Unités` add-unit dropdown to hide ineligible single-unit properties.
- Impact: Operators can no longer accidentally add extra units to single-unit assets from the UI, and direct DB or API writes are blocked as well.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (31 files / 93 tests), `pnpm -C apps/web-manager build` ✓.

## 2026-04-05
- Change type: Web + API + DB
- Description: Rebuilt `/dashboard/properties/add` into a real property setup flow. Added migration `0016_property_setup_fields.sql` for `properties.property_type`, `year_built`, `photo_urls`, plus richer unit metadata (`deposit_amount`, bedrooms, bathrooms, size, amenities, features). Extended domain/contracts/repositories and replaced the old property-create path with a transactional property-plus-units create flow: single-unit creates one unit, multi-unit creates many units from one shared template. The add form now supports single vs multi-unit selection, year built, rent, deposit, bedrooms, bathrooms, surface, amenities, features, managed-client selection, and shared photo uploads through Supabase Storage.
- Impact: Operators can onboard a realistic property portfolio in one submit instead of creating a thin property first and filling unit details later. Multi-unit setup now creates the requested number of units immediately while keeping photos shared at property level.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (30 files / 91 tests), `pnpm build` ✓.

## 2026-04-05
- Change type: Web + Infra
- Description: Disabled Next.js experimental `devtoolSegmentExplorer` in `apps/web-manager/next.config.ts` to avoid intermittent dev-only React Client Manifest failures involving `next-devtools/.../segment-explorer-node.js#SegmentViewNode` during dashboard navigation.
- Impact: Development navigation should stop hitting the transient `/dashboard/properties` 500 caused by the Next devtools segment explorer path, while production behavior remains unchanged.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (29 files / 89 tests), `pnpm build` ✓.

## 2026-04-05
- Change type: Web + Frontend
- Description: Moved property creation out of the `Biens` tab and into a dedicated `/dashboard/properties/add` screen. The main portfolio tab now shows a simple CTA card instead of the full property-create form, while the dedicated add page reuses the same scope-aware create flow and managed-client selection.
- Impact: The portfolio screen is lighter and more browseable, while property creation gets its own focused page.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (29 files / 89 tests), `pnpm build` ✓.

## 2026-04-05
- Change type: Web + Frontend
- Description: Added a property filter to the `Unités` tab inside `/dashboard/properties`. Operators can now narrow the units table to a single parent property while staying in the portfolio workspace.
- Impact: The new tabbed portfolio page is easier to scan when an organization manages many units across multiple properties.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (29 files / 89 tests), `pnpm build` ✓.

## 2026-04-05
- Change type: Web + Frontend
- Description: Renamed the `/dashboard/properties` area in operator navigation to `Portfolio` and split the screen into two tabs backed by the existing data: `Biens` and `Unités`. The portfolio page now separates property creation/listing from unit creation/listing while keeping the same route and scope-aware data source.
- Impact: Operators can switch between the building-level and unit-level view without leaving the same workspace, and the navigation language now reflects a broader portfolio surface instead of a single flat properties page.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (29 files / 89 tests), `pnpm build` ✓.

## 2026-04-05
- Change type: Web + Frontend
- Description: Restructured the operator sidebar into clearer navigation groups instead of one flat list. The shell now separates `Tableau de bord`, `Opérations locatives`, `Finances`, `Services`, and `Organisation`, while keeping the managed `Clients` entry inside the property-operations section when that capability exists.
- Impact: The main shell better matches operator mental models and prepares the navigation for future finance/service expansion without turning the sidebar into a long unstructured list.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (29 files / 89 tests), `pnpm build` ✓.

## 2026-04-05
- Change type: Web + Frontend
- Description: Upgraded `/dashboard/clients` from a static summary grid into a triage-friendly list. Each client card now includes active tenant count, overdue payment count, open maintenance count, urgent maintenance alerts, and the page sorts clients so the most operationally stressed portfolios appear first.
- Impact: Operators can spot which client portfolios need attention before drilling into the detail view, instead of opening each client one by one.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (29 files / 89 tests), `pnpm build` ✓.

## 2026-04-04
- Change type: Web + Frontend
- Description: Expanded `/dashboard/clients/[id]` from financial-only reporting into a more operational client portfolio view. Added client-scoped tenant and maintenance rollups derived from the managed property set: active tenant count, recent active leases/tenant roster, open/in-progress/urgent maintenance counters, and a recent maintenance snapshot with status and priority context.
- Impact: Client detail now helps operators monitor occupancy, cash, tenants, and maintenance from one place before drilling into tenants or maintenance modules separately.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (29 files / 89 tests), `pnpm build` ✓.

## 2026-04-04
- Change type: Web + API + Frontend
- Description: Expanded managed client detail into an actionable portfolio view. Added financial rollups on `/dashboard/clients/[id]` using the client-scoped managed property set plus filtered leases/payments: active leases, expected monthly rent, cash collected this month, and overdue balance. Added direct reassignment flow from client detail via new `PATCH /api/properties/[id]/client`, allowing managed properties to move between clients or become unassigned without opening property edit.
- Impact: Client pages now work as real portfolio management screens instead of passive summaries. Operators can inspect client-level financial health and rebalance managed properties directly from the client context.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (29 files / 89 tests), `pnpm build` ✓.

## 2026-04-04
- Change type: Web + Frontend
- Description: Added operator-facing managed clients navigation and portfolio views. Dashboard sidebar now exposes `Clients` only for operators with managed scope capability. Added `/dashboard/clients` list view with client-level property/unit/occupancy summaries and `/dashboard/clients/[id]` detail view with managed properties for that client. Property list/detail screens now deep-link client labels to the new client portfolio pages.
- Impact: Owner-client records are now navigable and useful in the shell instead of only being selectable during property edit/create. Operators can inspect managed portfolios grouped by client directly from the web app.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (28 files / 86 tests), `pnpm build` ✓.

## 2026-04-04
- Change type: Web + DB + API
- Description: Replaced free-text managed property client labeling with real org-scoped owner-client records. Added migration `0015_init_owner_clients.sql` with `owner_clients` table, `properties.client_id`, and backfill from legacy `client_name`. Extended property/domain/data-access layers so properties now carry `clientId` + display `clientName`. Added `GET/POST /api/owner-clients` plus property create/update validation against real client ids. Properties dashboard now loads owner clients, allows inline client creation, and uses client selection instead of free-text entry for managed properties.
- Impact: Managed portfolios can now be grouped on stable client entities instead of loose text labels, which is the foundation for client-level reporting and navigation later.
- Notes: `client_name` is still kept as a denormalized display field during this transition; the new source of truth is `properties.client_id -> owner_clients.id`.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (28 files / 86 tests), `pnpm build` ✓.

## 2026-04-04
- Change type: Web + API + Authorization
- Description: Closed remaining operator-scope refetch gaps in web-manager. `GET /api/tenants`, `GET /api/leases`, and `GET /api/payments` now filter results through the active owned/managed portfolio before returning to client-side screens. `POST /api/units` now rejects property targets outside the active scope, and `GET/PATCH/DELETE /api/units/[id]` now validate the unit against the active portfolio before read/write/delete.
- Impact: Client-hydrated pages such as unit detail can no longer pull org-wide tenants, leases, payments, or units after mount when the shell is set to `Mon parc` or `Parc gere`.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (27 files / 83 tests), `pnpm build` ✓.

## 2026-04-04
- Change type: Web + API + Authorization
- Description: Propagated the hybrid operator scope deeper across web-manager. Added scoped portfolio helper usage across tenants, leases, payments, maintenance, messages, and documents server pages plus route handlers. Property detail editing now supports `managementContext` and optional `clientName`. Tightened route authorization so payment and maintenance mutations validate active scope before write. Payment creation, lease creation, maintenance creation, and monthly rent-charge generation now reject cross-scope targets and rent generation is filtered by `properties.management_context` in the repository layer.
- Impact: `Mon parc` vs `Parc gere` now changes more than the shell. Operators see and mutate only the active portfolio slice across major modules, and recurring charge generation no longer leaks across owned/managed portfolios.
- Notes: Owner-client portfolio modeling is still intentionally deferred; managed grouping is still based on free-text `clientName`.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (27 files / 83 tests), `pnpm build` ✓.

## 2026-04-04
- Change type: Web + DB + UX
- Description: Implemented the first hybrid operator context slice for web-manager. Added cookie-backed operator scope resolution (`owned` vs `managed`) with `GET/POST /api/operator-context`, a dashboard shell switcher, scope-aware sidebar labeling, and server helpers derived from persisted role + `canOwnProperties`. Added migration `0014_property_management_context.sql` introducing `properties.management_context` and optional `client_name`. Extended property/domain/contracts/repository create/list flow to persist and filter by management context. Dashboard metrics and the properties page now resolve the active operator scope server-side and scope property/unit/lease/maintenance counts plus property creation accordingly.
- Impact: Mixed operators can switch between `Mon parc` and `Parc gere` in the shell; self-managed owners and pure managers are locked to their valid scope. Properties now carry explicit portfolio context, enabling real scoped filtering instead of onboarding-only variant copy.
- Notes: This slice scopes dashboard + properties only. Remaining modules (tenants, payments, maintenance detail flows, messages, documents) still need the same context propagated through their join paths.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (27 files / 83 tests), `pnpm build` ✓.

## 2026-04-03
- Change type: Infra + Frontend
- Description: Pinned `apps/web-manager` Next.js workspace root explicitly in `next.config.ts` via `outputFileTracingRoot` and `turbopack.root` to stop root inference from an unrelated external lockfile (`/Users/marcim/package-lock.json`).
- Impact: Web-manager dev/build now resolves against the repo root deterministically instead of an inferred parent directory, reducing stale asset and file-watching issues in local development.
- Tests: `pnpm -C apps/web-manager build` ✓. `pnpm -C apps/web-manager typecheck` still fails in existing `.next/types/validator.ts` generated state (`Cannot find module './routes.js'`), unrelated to this config change.

## 2026-04-03
- Change type: Mobile + Messaging + Navigation
- Description: Simplified tenant mobile information architecture to five top-level tabs only: `Accueil`, `Paiements`, `Maintenance`, `Inbox`, `Profil`. Moved lease and documents into a nested `Profil` stack (`/(tabs)/account/lease`, `/(tabs)/account/documents`) and replaced the flat tenant messages tab with a nested inbox flow (`/(tabs)/messages`, `/(tabs)/messages/[id]`). Tenant inbox cards now emphasize sender organization name, property name, and last message preview instead of lease/unit-heavy context. Added `organizationName` to tenant conversation payloads from the shared messaging repository so mobile can show who the thread is from cleanly.
- Impact: Tenant mobile navigation is narrower and more realistic, and messaging now behaves like a plain inbox/thread flow instead of a manager-style operations console.
- Notes: Home quick action for bail now routes into the profile stack. Tenant message detail intentionally hides the previous context card.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓ (26 files / 80 tests), `pnpm build` ✓, `pnpm -C apps/mobile-tenant typecheck` ✓.

## 2026-04-03
- Change type: Messaging + Mobile + API
- Description: Implemented tenant-side messaging read/send flow to complete two-way conversations. Added tenant messaging contracts/validators in `packages/api-contracts` and extended `MessageRepository` with tenant list/detail/send methods in Postgres data-access (ownership enforced by `tenants.auth_user_id`). Added mobile API routes in web-manager: `GET /api/mobile/messages/conversations`, `GET /api/mobile/messages/conversations/[id]`, `POST /api/mobile/messages/conversations/[id]/messages`. Added route tests for all three endpoints (auth, not found/validation, success). Added tenant mobile `Messages` tab with conversation search, conversation thread view, context card, and message composer wired to new endpoints.
- Impact: Tenant app now has live two-way messaging with management on existing conversation threads, matching manager-side messaging model.
- Notes: Conversation creation remains manager-initiated by design (approved v1 rule).
- Tests: `pnpm typecheck` ✓, `pnpm test` ✓ (26 files / 80 tests), `pnpm lint` ✓, `pnpm build` ✓, `pnpm -C apps/mobile-tenant typecheck` ✓.

## 2026-04-03
- Change type: Messaging + DB + API + Frontend
- Description: Implemented manager-side messaging v1 across schema, contracts, repositories, routes, services, tests, and dashboard UI. Added migration `0013_init_conversations_messages.sql` with `conversations` + `messages` tables (org-scoped), sender-side constraint, and indexes. Enforced one conversation per `(organization_id, tenant_id, unit_id)` and create-on-first-outbound-message via upsert in repository. Added manager inbox APIs: `GET/POST /api/messages/conversations`, `GET /api/messages/conversations/[id]`, `POST /api/messages/conversations/[id]/messages`. Added manager dashboard page `/dashboard/messages` + `MessagingManagementPanel` with search, property filter, conversation list sorting, thread view, context panel, and send/start actions. Added manager unread model using `manager_last_read_at` and tenant-authored message timestamps only.
- Impact: Managers now have a functional tenant messaging inbox with scoped conversations, quick context, and deterministic unread behavior per approved v1 constraints.
- Notes: Current slice is manager-side only; tenant-side UI/routes are next.
- Tests: `pnpm typecheck` ✓, `pnpm test` ✓ (23 files / 73 tests), `pnpm lint` ✓, `pnpm build` ✓.

## 2026-04-03
- Change type: Mobile + DB + API
- Description: Implemented maintenance photo upload and payment receipt navigation. Added `photo_urls text[]` column to `maintenance_requests` (migration `0012_maintenance_photo_urls.sql`). Extended `MaintenanceRequest` domain entity with `photoUrls: string[]`. Updated all SELECT/INSERT queries in the Postgres maintenance repository. Updated `POST /api/mobile/maintenance` to accept and store `photoUrls[]` (capped at 10, validated as strings). Mobile create form now supports picking up to 4 images via `expo-image-picker`, uploads them directly to Supabase Storage `maintenance-photos` bucket before submission, and shows a deletable thumbnail strip. Maintenance detail screen renders photo thumbnails that open full image on tap. Paid payment rows now show a "Voir les reçus →" link that navigates to the Documents tab.
- Impact: Tenants can attach visual evidence to maintenance requests. Documents tab accessible from paid payments for receipt lookup.
- Notes: Requires a `maintenance-photos` Supabase Storage bucket (public read, authenticated write).
- Tests: `pnpm typecheck` ✓, `pnpm -C apps/mobile-tenant typecheck` ✓, `pnpm test` ✓ (64 tests), `pnpm build` ✓.

## 2026-04-03
- Change type: Mobile + Infra
- Description: Made tenant mobile API base URL auto-resolve in dev by Expo host/platform, so no manual `.env` API URL switching. `EXPO_PUBLIC_API_BASE_URL` remains supported as explicit override and remains required outside dev.
- Impact: `apps/mobile-tenant/src/lib/env.ts` now resolves `apiBaseUrl` in order: explicit env -> Expo host URI -> platform fallback (`10.0.2.2` on Android emulator, `127.0.0.1` on others). `apps/mobile-tenant/.env` no longer hardcodes a local API URL.
- Tests: `pnpm -C apps/mobile-tenant typecheck` ✓.

## 2026-04-03
- Change type: Mobile + Infra
- Description: Fixed tenant mobile runtime regressions after the maintenance detail slice. Hardened the mobile API client to return structured failures on network/non-JSON server errors instead of throwing unhandled fetch exceptions. Fixed home dashboard to exit loading state when lease/payments requests fail. Restructured maintenance routes from a conflicting `maintenance.tsx` + `maintenance/[id].tsx` shape to a nested Expo Router stack (`maintenance/index.tsx`, `maintenance/[id].tsx`, `maintenance/_layout.tsx`) so the tab no longer lands on the detail screen with a missing id.
- Impact: Mobile tabs now fail visibly instead of hanging, and the maintenance tab opens its list screen correctly. Server reachability issues now surface as an explicit API/network error message in-app.
- Tests: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm test` ✓, `pnpm build` ✓, `pnpm -C apps/mobile-tenant typecheck` ✓.

## 2026-04-03
- Change type: Mobile + API
- Description: Implemented tenant documents read flow. Added tenant-only endpoint `GET /api/mobile/documents` in web-manager using bearer-token session extraction and lease-scoped document visibility. The route resolves the authenticated tenant's current lease, combines lease-attached and tenant-attached documents, deduplicates, sorts by newest first, and returns a mobile-safe document list. Added mobile tenant `Documents` tab with type filters, loading/error/empty states, and tap-to-open document links.
- Impact: Tenant mobile app now exposes lease agreements, receipts, and notices as a real read surface instead of a missing tab. Documents remain scoped to the authenticated tenant's current lease context.
- Tests: Added route tests for `/api/mobile/documents` (unauthenticated, forbidden, no active lease, success). Full gates pending current run.

## 2026-04-02
- Change type: API + Infra
- Description: Stabilized invite-activation slice quality gates. Updated invitation route unit tests (`/api/mobile/invitations/validate`, `/api/mobile/invitations/accept`, `/api/tenants/[id]/invite`) to mock shared repository factories so tests do not instantiate real Postgres dependencies in Vitest. Updated lease service tests to include newly required tenant-invitation repository methods in mocked `TenantLeaseRepository` objects. Added root pnpm override to pin `@types/react` to `19.0.14` and remove cross-workspace React type splits that were breaking web-manager typecheck/build.
- Impact: Invite activation and lease test coverage now runs fully isolated from DB env (`DATABASE_URL` no longer required for these unit tests). Workspace type system is consistent across web and mobile package installs, eliminating React namespace incompatibility errors during Next.js type validation.
- Tests: `pnpm typecheck` ✓, `pnpm test` ✓ (46 tests), `pnpm build` ✓.

## 2026-04-02
- Change type: Mobile + API
- Description: Implemented Slice 5 item 3 (tenant lease read). Added tenant-only endpoint `GET /api/mobile/lease` in web-manager using bearer-token session extraction (`extractAuthSessionFromRequest`) and strict tenant-role guard (`requireTenantSession`). Extended `TenantLeaseRepository` with `getCurrentLeaseByTenantAuthUserId(...)` and implemented Postgres query selecting the latest active/pending lease for the authenticated tenant within organization scope. Mobile app `/(tabs)/lease` now calls this endpoint and renders loading, error (with retry), empty (no active lease), and data states.
- Impact: Tenant mobile app now has real lease read functionality wired end-to-end from mobile UI to API and DB repository layer, with role-safe access boundaries.
- Tests: Added route tests for `/api/mobile/lease` (unauthenticated, non-tenant forbidden, success) and updated lease service test mocks for expanded repository interface. Gates passing: `pnpm typecheck`, `pnpm -C apps/mobile-tenant typecheck`, `pnpm test`, `pnpm build`.

## 2026-04-02
- Change type: Mobile + Infra
- Description: Scaffolded `apps/mobile-tenant` Slice 5 foundation and auth base with Expo + Expo Router. Added package setup (`package.json`, `app.json`, `babel.config.js`, `tsconfig.json`, `expo-env.d.ts`) and route structure: auth login (`/(auth)/login`) and guarded tabs (`Accueil`, `Bail`, `Maintenance`, `Paiements`, `Compte`). Implemented mobile auth context with Supabase session bootstrap, auth state listener, sign-in/sign-out methods, and route-guard redirects in root layout. Added env/config modules (`src/lib/env.ts`, `src/lib/supabase.ts`) plus typed API client seed (`src/lib/api-client.ts`) for next slices.
- Impact: Tenant mobile app now has a real runnable shell with persistent authentication and protected navigation, ready to plug lease/maintenance/payments read/write APIs in follow-up slices.
- Tests: Typecheck deferred until dependencies are installed in `apps/mobile-tenant` (`tsc` missing before install).

## 2026-04-02
- Change type: API + Frontend + Authorization
- Description: Implemented permission guards for payments and maintenance verticals (same pattern as leases). Payments: RECORD_PAYMENT on create/mark-paid/generate, VIEW_PAYMENTS on list/detail. Maintenance: MANAGE_MAINTENANCE on create, VIEW_MAINTENANCE on list/detail, UPDATE_MAINTENANCE_STATUS on patch. All route handlers and dashboard pages wired with `createTeamFunctionsRepo()`. Added `getMembershipById` to `AuthRepository` interface and `PostgresAuthRepository`. Added `updateMemberFunctions` service + `PATCH /api/organizations/members/:id/functions` endpoint to reassign functions for existing property_manager members. Team management panel updated with inline "Éditer" button per property_manager row and inline checkbox editor with save/cancel.
- Impact: Payments and maintenance operations now enforce function-based access. Team leads can update a member's assigned functions post-invite without reinviting.
- Tests: 38 passed (12 test files); typecheck clean. Updated payments/[id] and maintenance/[id] test mocks to include `createTeamFunctionsRepo` and corrected happy-path session role to `"landlord"` to bypass permission check in GET route unit tests.
- Notes: Properties, tenants, and documents modules still use role-based access; migrate in subsequent slices.

## 2026-04-01
- Change type: API + Frontend
- Description: Implemented email-based user lookup for team member invites. Replaced raw UUID (`userId`) input with email-based workflow: team invite form now takes email, validates it, calls new `POST /api/organizations/members/lookup` endpoint which queries Supabase Admin API to resolve email to `userId`, then proceeds with existing invite flow. Added contract types `LookupUserByEmailInput` + `LookupUserByEmailOutput` and validator `parseLookupUserByEmailInput`. Endpoint requires `SUPABASE_SERVICE_ROLE_KEY` for admin queries.
- Impact: Team members can now be invited by email instead of requiring manual UUID entry. Better UX: email input field with validation, automatic lookup on form submission, single-step invite flow.
- Tests: All 38 tests pass; `pnpm typecheck`, `pnpm lint`, `pnpm build` clean.
- Notes: Requires `SUPABASE_SERVICE_ROLE_KEY` environment variable to be set on server (Node.js API routes only, not middleware/Edge).

## 2026-03-31
- Change type: API + Authorization
- Description: Implemented Phase 3 (first vertical) by enforcing function-based permissions on leases. Added real permission helper behavior (`requirePermission`) with landlord bypass and property_manager function checks (`listMemberFunctions`). Leases operations now guarded by capabilities: `CREATE_LEASE` for create, `VIEW_LEASE` for list/detail read, `EDIT_LEASE` for detail patch. Wired `teamFunctionsRepository` dependency through leases route handlers and dashboard lease-loading paths to keep server-rendered pages aligned with API authorization rules.
- Impact: Team functions now affect real behavior, not only invite metadata. A property_manager lacking lease permissions is blocked from lease read/write operations (403). Existing managers with no assigned functions keep temporary backward-compatible access.
- Tests: Included in passing root `pnpm typecheck`, `pnpm test`, and `pnpm build` (12 test files, 38 tests). Added coverage for missing `view_lease` (route) and missing `create_lease` (service).
- Notes: Remaining modules (payments, maintenance, properties, tenants, documents) still use role-based access and should be migrated to permission guards in subsequent slices.

## 2026-03-31
- Change type: API + Frontend + Data Layer
- Description: Implemented Phase 2 of the team functions system. Team invite flow now supports assigning real org-scoped functions during invite (`functions[]` in payload) with server-side validation and persistence through `TeamFunctionsRepository`. Added business rules: `property_manager` invites must include at least one function, landlords cannot receive functions, and only landlords can assign `ADMIN`. Team dashboard now renders available functions in the invite form, filters out `ADMIN` for property managers, and shows assigned function badges per member.
- Impact: Team members can now be onboarded with structured work functions instead of implicit full access. The team page is now the operational control point for function-aware invites and visibility, while preserving the existing base role model.
- Tests: Included in passing root `pnpm typecheck`, `pnpm test`, `pnpm lint`, and `pnpm build` (12 test files, 36 tests).
- Notes: Route-level permission enforcement across properties/leases/payments/maintenance is still pending; current phase only makes membership invites and team visibility function-aware.

## 2026-03-31
- Change type: DB + API + Data Layer
- Description: Implemented Phase 1 of Role vs Function (Permissions) System. Separated concerns: roles (who you are: landlord/property_manager) now distinct from functions (what you can do: LEASING_AGENT/ACCOUNTANT/MAINTENANCE_MANAGER/ADMIN). Added two new database tables (`team_functions` and `member_functions`) with org-scoped function templates and member function assignments. Created migrations `0009_team_functions_and_permissions.sql` (schema + validation triggers) and `0010_seed_default_team_functions.sql` (seeds 4 default functions per org). Added `Permission` enum and `TeamFunctionCode` enum to api-contracts. Extended data-access with `TeamFunctionsRepository` (19 methods: list/get functions, assign/revoke member functions, check member permissions). Updated team-members service to support function-based escalation guards (property_manager cannot assign ADMIN function). Updated invite validation to accept optional `functions` array in payload. All gates passing: typecheck, lint, build.
- Impact: Codebase now has permissions infrastructure ready for Phase 2 (UI) and Phase 3 (route guards). Org teams can be built on granular access control model while preserving backward-compatible role-based defaults. Database triggers ensure data integrity (cross-org assignments blocked).
- Tests: No new tests in Phase 1 (schema + data-layer setup); quality gates: `pnpm typecheck` ✓, `pnpm lint` ✓, `pnpm build` ✓.
- Notes: Function assignment in invite payload prepared but commented out in service (ready for Phase 2 UI). Seeds create full permission buckets per org on first deploy.

## 2026-03-31
- Change type: API + Frontend
- Description: Expanded Teams/Memberships invite model so both `landlord` and `property_manager` can invite team members. Invite payload now supports target role selection (`property_manager` or `landlord`) via contracts validator updates. Added escalation guard: property managers cannot invite landlords. Updated Team UI invite form with role selector and inviter-role-aware options.
- Impact: Team growth no longer bottlenecked on landlord-only flow; organizations can delegate team onboarding to managers while preventing upward role escalation.
- Tests: Included in passing root `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` (12 test files, 34 tests).

## 2026-03-31
- Change type: API + Frontend
- Description: Implemented Teams/Memberships slice for web-manager. Added new API contracts for memberships (`ListOrganizationMembersOutput`, `InvitePropertyManagerInput/Output`) and validator `parseInvitePropertyManagerInput`. Extended auth repository with organization member listing and membership creation methods (`listMembershipsByOrganization`, `createOrganizationMembership`). Added app service layer for team operations (`listOrganizationMembers`, `invitePropertyManager`) with organization scoping and landlord-only invite enforcement. Added new route `GET/POST /api/organizations/members`. Added new dashboard page `/dashboard/team` and `TeamManagementPanel` UI to list members and add a `property_manager` by user ID with optional `canOwnProperties` capability. Added route tests for auth rejection, validation, success list, and invite creation.
- Impact: Landlords can now manage team memberships inside their current organization context and add property managers without touching database manually. Access remains scoped to `session.organizationId` and non-landlord operators cannot invite members.
- Tests: Included in passing root `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` (12 test files, 32 tests).

## 2026-03-31
- Change type: API + Frontend
- Description: Implemented Slice 4 — Documents Depth. Added `GET /api/session` route returning `{ userId, organizationId, role }` for client-component consumption. Created `ContextualDocumentPanel` component: fetches its own session context, lists documents filtered to a specific attachment (type + id), and handles real Supabase Storage upload (`documents` bucket: `{orgId}/{attachmentType}/{attachmentId}/{ts}-{filename}`) then records metadata via `POST /api/documents`. Replaced placeholder URL in `DocumentManagementPanel` with the same real Supabase Storage upload flow. Added `ContextualDocumentPanel` to the bottom of all four entity detail pages: lease, tenant, unit, and property — pre-wired with the appropriate `attachmentType` and `attachmentId`.
- Impact: Documents are now contextually accessible from every entity detail page; upload creates a real file in Supabase Storage and records metadata in the `documents` table; standalone documents page upload also fixed. Prerequisite: `documents` storage bucket must be created in Supabase dashboard as a public bucket.
- Tests: Included in passing root `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` (29 routes).

## 2026-03-31
- Change type: API + DB + Frontend
- Description: Implemented Slice 3 — Maintenance Workflow Depth. Added migration `0008_maintenance_workflow_depth.sql` with assignee/notes/update timestamp fields on `maintenance_requests` plus new `maintenance_request_events` timeline table. Extended maintenance domain/contracts/repository with actionable fields (`assignedToName`, `internalNotes`, `resolutionNotes`) and timeline events. Replaced status-only PATCH flow with richer maintenance-update flow (status + assignment + notes). Upgraded maintenance detail route GET to return `{ request, timeline }` and maintenance detail UI to support assignment, note updates, status transitions, and lifecycle history rendering. Updated maintenance list filter label from "En cours" to "Assignées" and made dashboard maintenance count reflect active workload only (`open` + `in_progress`).
- Impact: Operators can assign requests, maintain internal/resolution notes, and track visible lifecycle history; request detail is now operationally actionable while preserving existing status controls.
- Tests: Included in passing root `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build`.

## 2026-03-31
- Change type: API + DB + Frontend
- Description: Implemented Slice 2 — Rent Ledger / Monthly Charge Generation. Added `charge_period TEXT` column + partial unique index on `payments` table (`0007_add_charge_period_to_payments.sql`). Extended `Payment` domain type with `chargePeriod`. Added `GenerateRentChargesInput/Output` contracts and `parseGenerateRentChargesInput` validator. Added `generateMonthlyCharges` to `PaymentRepository` and implemented via single INSERT…SELECT using `gen_random_uuid()` with `ON CONFLICT DO NOTHING`. Added `generateRentCharges` app-service function. Created `POST /api/payments/generate` route. Updated payments UI with a period picker + "Générer loyers" button; table now shows a "Période" column distinguishing generated charges (YYYY-MM badge) from manual entries.
- Impact: Active leases can now generate monthly rent obligations deterministically; duplicate generation for the same lease+month is blocked at DB level; overdue logic runs on page load; manual payment recording unchanged.
- Tests: Included in passing root `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build`.

## 2026-03-31
- Change type: Frontend
- Description: Refocused leases dashboard page on read-side lease information only by removing in-page lease creation/assignment controls and deleting related unused form/types wiring.
- Impact: Lease assignment now lives on unit detail flow; leases page now serves status-filtered lease visibility (summary + table) without duplicate assignment entry point or lingering dead UI code.
- Tests: Included in passing root `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build`.

## 2026-03-31
- Change type: API
- Description: Expanded detail-route test coverage with one happy-path GET case for each hardened manager route family: properties, tenants, leases, units, maintenance, and payments.
- Impact: Route coverage is now less failure-path-heavy, giving a basic safety net for successful operator retrieval flows across the main detail endpoints without widening runtime scope.
- Tests: Included in passing root `pnpm test`, `pnpm lint`, `pnpm typecheck`, and `pnpm build`.

## 2026-03-31
- Change type: API
- Description: Hardened payment detail GET route with operator-only access enforcement and added lightweight payment detail route tests covering tenant-role rejection on `GET` and invalid `paidDate` validation on `PATCH`.
- Impact: Payment detail endpoints now match the same route-level safety pattern as properties, tenants, leases, units, and maintenance, removing the last remaining session-only detail GET among core manager routes.
- Tests: Included in passing root `pnpm test`, `pnpm lint`, `pnpm typecheck`, and `pnpm build`.

## 2026-03-31
- Change type: API
- Description: Hardened unit detail route with operator-only access enforcement and explicit PATCH validation, and extended maintenance detail GET to the same operator guard. Added lightweight detail-route tests for `/api/units/[id]` and `/api/maintenance/[id]` covering tenant-role rejection and invalid PATCH payloads.
- Impact: Unit and maintenance detail endpoints now follow the same route-level safety pattern as properties, tenants, and leases, removing remaining session-only detail access and preventing silent fallback on invalid unit status updates.
- Tests: Included in passing root `pnpm test`, `pnpm lint`, `pnpm typecheck`, and `pnpm build`.

## 2026-03-31
- Change type: API
- Description: Hardened tenant and lease detail routes with operator-only access enforcement and explicit PATCH validation. Added lightweight tests covering tenant-role rejection and invalid PATCH payloads for both `/api/tenants/[id]` and `/api/leases/[id]`.
- Impact: Week 2 now extends the same safe detail-route guard/validation pattern used for properties to tenant and lease records, removing session-only access on these endpoints and preventing silent fallback behavior on invalid lease updates.
- Tests: Included in passing root `pnpm test`, `pnpm lint`, `pnpm typecheck`, and `pnpm build`.

## 2026-03-31
- Change type: API
- Description: Added lightweight access-control sanity coverage for operator dashboard and middleware redirects. Created tests for dashboard layout redirects (unauthenticated and tenant) plus middleware redirect behavior for unauthenticated dashboard access and authenticated login access.
- Impact: Week 1 Lite stabilization now covers both route-level property protections and top-level shell/navigation access control, reducing regression risk on the main operator entry flow.
- Tests: Included in passing root `pnpm test`, `pnpm lint`, `pnpm typecheck`, and `pnpm build`.

## 2026-03-31
- Change type: Infra
- Description: Started Week 1 Lite stabilization pass. Replaced root placeholder quality scripts with real workspace commands, added minimal web-manager test harness (Vitest), and created initial API route tests for properties (POST and detail route guard/validation cases).
- Impact: Quality commands now execute real checks from repo root (`lint`, `typecheck`, `test`, `build`). Properties route coverage now includes success/auth/forbidden/validation paths with lightweight tests to prevent regressions while keeping scope small.
- Tests: `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` pass from root.

## 2026-03-31
- Change type: Other
- Description: Split `project-context.md` into focused on-demand docs under `docs/context/` (`roles-and-auth`, `features-tenant`, `features-manager`, `features-owner-admin`, `brand`) and slimmed `project-context.md` to core product/architecture context plus links. Updated workspace `.claude/CLAUDE.md` to keep ADR docs on-demand only (no auto-injection).
- Impact: Agent context loading is lighter by default, while detailed role/feature/brand guidance remains available by targeted file reads.
- Tests: N/A (documentation and agent-instruction update only).

## 2026-03-31
- Change type: Frontend
- Description: Fixed onboarding build blocker by converting `/onboarding` page from client-side `useSearchParams` usage to server-side `searchParams` props.
- Impact: Next.js production build no longer fails with missing Suspense boundary error on onboarding prerender.
- Tests: Included in root `pnpm build` pass.

## 2026-03-30
- Change type: Feature
- Description: Implemented document management system (Slice 5) with DB migration `0006_init_documents.sql`, domain entities, API contracts, data-access repository, API routes (`/api/documents`, `/api/documents/[id]`), and frontend dashboard page with document upload/list/delete. Documents support 6 types (lease_agreement, receipt, notice, id, contract, other) and attach to 4 entity types (property, unit, tenant, lease). Created `DocumentManagementPanel` component with filtering, type badges, and file metadata display. Added documents link to sidebar navigation.
- Impact: Users can now upload, view, filter, and delete documents attached to properties, units, tenants, or leases. Document metadata tracked in DB (filename, URL, size, MIME type, document type, attachment info, uploader). UI provides type filtering and visual organization.
- Tests: Migration applied successfully (`0006_init_documents.sql`), TypeScript compilation passed with no errors.

## 2026-03-30
- Change type: Frontend
- Description: Converted dashboard from client component with placeholder data to async server component showing real metrics. Created `fetchDashboardMetrics()` helper that queries DB for property count, unit count, tenant count, lease count, and maintenance request count. Updated variant-specific stat cards to display real data. Calculated occupancy rate (leases/units). Added empty state with "Ajouter une propriété" CTA when no data exists. Dashboard now shows live operational metrics instead of "—" placeholders.
- Impact: Dashboard provides immediate value with real data. Users see accurate counts for properties, units, tenants, leases, maintenance requests, and occupancy rate. Empty state guides new users to create first property. Metrics update on page refresh.
- Tests: Dashboard metrics ready for testing with real data.

## 2026-03-30
- Change type: Frontend
- Description: Simplified onboarding page from multi-step wizard to welcome-only screen. Shows account-type specific welcome message and recommended next steps (add properties, configure units, manage tenants). Provides two CTAs: "Accéder au tableau de bord" and "Ajouter une propriété". Removes forced property/unit creation during onboarding, allowing users to set up at their own pace from dedicated property management interface.
- Impact: Onboarding no longer blocks users with required forms. Users can explore dashboard immediately and add properties when ready. Respects that property setup can be time-consuming for users with multiple properties. Better UX for complex setups.
- Tests: Onboarding flow simplified and ready for testing.

## 2026-03-30
- Change type: API
- Description: Standardized authentication to cookie-based approach across all API routes. Created `extractAuthSessionFromCookies()` helper function in `session-adapter.ts` that reads Supabase session from cookies (Edge runtime compatible). Updated all API routes to use cookie auth instead of Bearer tokens: organizations, properties, units, tenants, leases, payments, maintenance (including detail routes). Updated client `postWithAuth()` to use `credentials: "include"` instead of sending Authorization Bearer header.
- Impact: Consistent cookie-based auth flow throughout web-manager app. All server components, API routes, and client components now use cookies. No more mixed Bearer/cookie authentication. Edge runtime compatible.
- Tests: Ready for end-to-end testing - need to verify property creation flow works with new auth mechanism.

## 2026-03-30
- Change type: Other
- Description: Expanded `project-context.md` with detailed account type capabilities breakdown for the three operator types (`self_managed_owner`, `manager_for_others`, `mixed_operator`). Added comprehensive feature lists showing UI composition differences, team management capabilities, and context switching behavior. Clarified that all operator types use the same web-manager platform with different capabilities (not separate systems). Updated Feature Set section with detailed breakdown for Tenant (mobile only), Landlord/Property Manager (web core product), Property Owner (read-only portal), and Platform Admin (internal). Created `.claude/CLAUDE.md` with mandatory pre-work checklist referencing project docs.
- Impact: Project documentation now provides explicit guidance on capability differences between account types, what features are available/restricted per type, and how team management works. Establishes clear boundaries between tenant mobile app vs operator web platform. AI agent now has checklist to consult project docs before code changes.
- Tests: N/A (documentation update only).

## 2026-03-30
- Change type: Frontend
- Description: Implemented clean onboarding flow with cookie-based authentication. Fixed Edge runtime error in middleware by replacing `createAuthRepositoryFromEnv()` (Node.js) with Supabase client query for `organization_memberships`. Updated `create-account` API route to use cookies instead of Bearer token. Simplified account-type page frontend to remove token logic. Applied migration `0005_init_organization_memberships.sql`. Created `/mobile-app` page for tenant download prompt and updated account-type picker to redirect tenant selection to download page instead of showing error.
- Impact: Onboarding flow now works: middleware checks memberships via Supabase (Edge-compatible), API creates membership via cookies, tenant selection redirects to mobile app download page. Clean cookie-based auth throughout. No more "must be logged in" error or Edge runtime crashes.
- Tests: Migration applied successfully, onboarding flow tested end-to-end.

## 2026-03-29
- Change type: API
- Description: Completed cleanup + first implementation scaffold for Slice 1 (Organization, Property, Unit). Removed legacy `apps/web-user`, added DB migration `0001_init_organizations_properties_units.sql`, introduced domain entities, API contracts + validation parsers, data-access repository interfaces, and web-manager service skeleton endpoints (`createOrganization`, `createProperty`, `createUnit`, `listProperties`).
- Impact: Project is now aligned to operations-first architecture with a concrete first vertical slice across DB/domain/contracts/repository/service layers under the new `web-manager` app.
- Tests: Deferred (structure and slice scaffold; runtime tests to be added in next pass).

## 2026-03-29
- Change type: DB
- Description: Implemented real Postgres repository layer for Slice 1 (`packages/data-access/src/properties/postgres-organization-property-unit.repository.ts`) with env-driven connection factory, added web-manager route handlers (`/api/organizations`, `/api/properties`, `/api/units`, `/api/properties/with-units`), and added Supabase token session adapter for server-side auth extraction.
- Impact: Slice 1 is no longer scaffold-only; it now has executable DB-backed create/list endpoints wired to auth session context and repository factories.
- Tests: Applied migration live with `psql` using `.env` (`0001_init_organizations_properties_units.sql`) and verified tables exist (`organizations`, `properties`, `units`).

## 2026-03-29
- Change type: Infra
- Description: Scaffolded new operations-first monorepo structure: `apps/mobile-tenant`, `apps/web-manager`, `apps/web-owner`, `apps/web-admin`, and packages `domain`, `api-contracts`, `data-access`, `ui`, `config`; added root workspace files (`package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.gitignore`, root `README.md`) and package/app README placeholders.
- Impact: Project now has a clean multi-surface structure aligned to TenantCloud-style product direction, ready for first implementation slices (organization/property/unit, lease, payment, maintenance). Existing legacy `apps/web-user` directory remains for explicit later cleanup/migration.
- Tests: N/A (structure and workspace baseline scaffolding only).

## 2026-03-29
- Change type: Other
- Description: Rebased product direction to a TenantCloud-style property operations SaaS. Rewrote `project-context.md` around 4 sides (tenant mobile, landlord/manager web, owner read-only, platform admin), 9 core entities (organization/property/unit/lease/tenant/payment/maintenance/conversation/document), and 3 primary workflows (onboarding, rent, maintenance).
- Impact: Product truth source now explicitly prioritizes operational property-management flows over listing-centric scope. Updated blueprint guardrails in `docs/blueprint/charter/project-charter.md` and `docs/blueprint/ai/agent-system.md` to enforce this priority in future implementation work.
- Tests: N/A (documentation and operating-rules update only).

## 2026-03-29
- Change type: Other
- Description: Added full UI screen-flow map to `project-context.md` for all 4 product sides: tenant mobile app, landlord/manager web dashboard, owner simplified portal, and platform admin internal system.
- Impact: Product context now includes concrete navigation/screen structure (auth, dashboard, core modules, detail views) to guide feature slicing, API contracts, and route planning.
- Tests: N/A (product knowledge update only).

## 2026-03-29
- Change type: Other
- Description: Added brand system and localization standards to `project-context.md`: palette (`#FFFFFF`, `#0063FE`, `#010A19`), GALANO GROTESQUE typography guidance (Semi Bold for wordmark/headings, Regular for body), and French-first language direction for DRC market.
- Impact: Future UI/copy decisions now have explicit visual identity and language defaults aligned to brand and target market.
- Tests: N/A (product knowledge and design direction update only).

## 2026-03-29
- Change type: Other
- Description: Added explicit product inspiration note in `project-context.md` naming TenantCloud as primary inspiration and defining boundaries: emulate workflow model, avoid direct cloning of brand assets/copy.
- Impact: Future product and UX decisions now have a clear benchmark while preserving Hhousing identity and DRC-specific adaptation.
- Tests: N/A (product strategy documentation update only).

## Entry Rules

- Append only meaningful changes.
- Group related changes into one entry.
- Use concise, factual descriptions.
- Include DB, API, structure, and important logic decisions.
- Record deferred testing gaps when relevant.

## Template

## YYYY-MM-DD
- Change type: DB | API | Frontend | Mobile | Infra | Other
- Description: <what changed>
- Impact: <contracts, tables, routes, folders, logic>
- Tests: <added, updated, or deferred>

## Example

## 2026-03-28
- Change type: DB
- Description: Added `resources` table and linked media records.
- Impact: New resource creation flow uses shared DTOs and repository contracts.
- Tests: Added repository tests for create and duplicate-name failure.

---

## 2026-03-28
- Change type: Other
- Description: Imported project blueprint (charter, architecture map, dependency boundaries, quality gates, ADR template, AI agent system docs). Created `project-context.md` with product purpose, user types, workflows, glossary, non-goals, and fixed tech decisions. Added `docs/decisions/ADR-001-adopt-project-blueprint.md`.
- Impact: Establishes operating rules, monorepo structure conventions, error contracts, approval gates, and dependency boundary enforcement for all future work.
- Tests: N/A

---

## 2026-03-28
- Change type: Infra
- Description: Added root workspace scripts (`lint`, `typecheck`, `test`, `build`) in `package.json` and wired CI workflow at `.github/workflows/ci.yml` to run setup, lint, typecheck, test, and build gates on PRs and pushes to `main`/`develop`.
- Impact: Establishes baseline local quality commands and required CI gates aligned with blueprint quality policy.
- Tests: Deferred (no app/package test targets exist yet in this docs-only phase).

---

## 2026-03-28
- Change type: Infra
- Description: Bootstrapped runnable monorepo baseline with `apps/web-user` and `packages/domain` (TypeScript source, tests, package-level scripts), added pnpm workspace file, and root tooling configs for TS + ESLint.
- Impact: Repository now has minimal executable workspace targets so root `lint`, `typecheck`, `test`, and `build` commands run against real packages.
- Tests: Added minimal Vitest coverage in app and domain packages.

---

## 2026-03-28
- Change type: API
- Description: Implemented Phase 3 tiny vertical slice `create listing intent` with shared API contracts (`packages/api-contracts`), domain draft-creation rules (`packages/domain`), and app-layer use case with auth + boundary validation (`apps/web-user`).
- Impact: Added typed `ApiResult` contract, request parser, role-based authorization (`manager|owner|admin`), domain invariant checks, and exported slice entry points while preserving package boundaries.
- Tests: Added contracts validation tests, domain success/failure tests, and app use-case tests for auth, validation, and success paths.

---

## 2026-03-28
- Change type: API
- Description: Added Phase 4 application service and endpoint surface for listing-intent creation, introduced `packages/data-access` with an in-memory repository, and added public Supabase env parsing with `.env.example`.
- Impact: The web app now exposes a server-style `POST` handler module, the create-listing-intent flow persists through a repository interface, and future Supabase/Postgres integration has a dedicated data-access seam without crossing domain boundaries.
- Tests: Added repository tests, application service persistence/auth tests, endpoint status-mapping tests, and config-loader tests.

---

## 2026-03-28
- Change type: DB
- Description: Added Phase 5 SQL migration for `listing_intents`, implemented a Postgres-backed listing-intent repository in `packages/data-access`, and switched the default POST handler persistence path to env-driven database configuration via `DATABASE_URL`.
- Impact: Listing-intent creation now has a real database persistence seam and migration artifact, while app and domain layers remain unchanged behind the repository interface.
- Tests: Added database env-loader tests, Postgres repository mapping tests, updated handler tests for config-error behavior, and revalidated full workspace gates.

---

## 2026-03-28
- Change type: API
- Description: Added a Next-compatible route wrapper (`POST`) for listing-intent creation and an auth session extraction adapter based on request headers; added route-level end-to-end tests through the service and repository seam.
- Impact: Request handling now has a concrete route entry (`app/api/listings/intents/route.ts`) with JSON parsing + auth extraction before calling the existing handler/service path.
- Tests: Added session adapter tests and route tests; full lint/typecheck/test/build gates passed. Attempted local migration execution, but skipped because `DATABASE_URL` was not set in terminal environment.

---

## 2026-03-28
- Change type: API
- Description: Finalized the listing-intent slice by replacing header-trust auth with Supabase bearer-token session extraction, adding injectable route session extraction for tests, and exporting the updated route/session APIs.
- Impact: The route now authenticates from `Authorization: Bearer <jwt>` via Supabase user lookup and maps role metadata to platform roles, removing direct trust of client role headers.
- Tests: Updated auth and route tests for token-based extraction; full typecheck/test/build passed after adding `@supabase/supabase-js`. Migration apply attempt from `.env` failed in this environment due DNS resolution to Supabase DB host.

---

## 2026-03-28
- Change type: Frontend
- Description: Started platform UI build with a Next.js App Router shell in `apps/web-user`: added root layout, feed homepage with listing cards, create-listing page wired to POST `/api/listings/intents`, and listing detail route scaffold.
- Impact: The web app now has navigable user-facing pages and a functional form path to the existing listing-intent API slice, enabling real UI-driven testing of create flow.
- Tests: Existing route/service/auth tests retained; workspace gates re-run after dependency and TSX config updates.

---

## 2026-03-28
- Change type: API
- Description: Added read side for listing intents: new app services (`getListingIntents`, `getListingIntentById`), GET routes (`/api/listings/intents`, `/api/listings/intents/[id]`), shared read contracts, and repository list support in in-memory/Postgres adapters.
- Impact: Create+Read vertical slice is now live with auth-scoped listing retrieval for feed/detail surfaces and consistent typed API responses across packages.
- Tests: Added service tests and route tests for GET success/error paths, plus repository list tests; re-ran workspace `test`, `lint`, `typecheck`, and `build` successfully.

---

## 2026-03-28
- Change type: Frontend
- Description: Added list pagination and purpose/status filtering flow for listing-intent reads. GET list route now parses query params (`page`, `pageSize`, `purpose`, `status`), service applies scoped filters + pagination, and homepage uses search params to render filter + pagination controls.
- Impact: Feed moved from flat list retrieval to query-driven list reads with typed pagination metadata, enabling scalable browsing and consistent API behavior for future search/filter expansion.
- Tests: Added service and route tests for pagination/filter query handling; re-ran workspace `test`, `lint`, `typecheck`, and `build` successfully.

---

## 2026-03-28
- Change type: Frontend
- Description: Extended listing-intent read filters with `locationContains`, `minPriceUsd`, and `maxPriceUsd`; wired query parsing in GET route, service-level filtering, and homepage GET filter form that preserves filter state across pagination/purpose links.
- Impact: Users can now narrow feed results by location text and price range without leaving server-rendered flow, while API query semantics remain typed and backward-compatible.
- Tests: Added/updated service and route tests for location + price filters; re-ran workspace `test`, `lint`, `typecheck`, and `build` successfully.

---

## 2026-03-28
- Change type: Frontend
- Description: Closed the listing-intent read slice with typed sort support (`latest|priceAsc|priceDesc`) across contracts, route query parsing, service ordering, API client query generation, and homepage controls; added a `Clear filters` action and preserved sort state through pagination/filter links.
- Impact: Read surface now supports stable filtering + sorting + paging combinations in one server-rendered flow, making feed browsing production-ready for this slice.
- Tests: Added service and route tests for sort query handling; re-ran workspace `test`, `lint`, `typecheck`, and `build` successfully.

---

## 2026-03-28
- Change type: Frontend
- Description: Added Supabase browser-session auth flow for real-user UI usage (`/login`, header auth status, logout), switched create page to active session token, and restored missing feed/detail pages as session-backed client views consuming existing read APIs with filters/sort/pagination.
- Impact: Users can now log in and see real scoped listing data on feed and detail screens without manual bearer-token input; the accidental removal of root feed/detail page files was resolved.
- Tests: Re-ran full workspace gates (`test`, `typecheck`, `lint`, `build`) successfully after restoration.

---

## 2026-03-28
- Change type: API
- Description: Implemented listing-intent lifecycle + moderation foundations: expanded status model to `draft|submitted|approved|rejected`, added domain transition rules, repository `listAll` + `updateStatus`, review-scope list reads, and PATCH status endpoint with creator/reviewer authorization.
- Impact: API now supports owner submit-for-review and manager/admin approval queue semantics with shared contracts and DB migration (`0002_expand_listing_intent_statuses.sql`).
- Tests: Added transition-rule tests and updated route tests for reviewer read behavior; workspace `typecheck`, `test`, `lint`, and `build` all passed.

---

## 2026-03-28
- Change type: Frontend
- Description: Added route-protection redirects via shared auth session hook, manager review queue page (`/review`) with approve/reject actions, listing detail submit-for-review action, and full email flows (`/auth/confirm`, `/forgot-password`, `/reset-password`) including login next-path redirects.
- Impact: Protected pages now redirect unauthenticated users to login, moderation can be completed from UI, and account confirmation/password recovery paths are usable end-to-end.
- Tests: Re-ran full workspace gates (`typecheck`, `test`, `lint`, `build`) successfully after UI integration.

---

## 2026-03-28
- Change type: DB
- Description: Attempted to apply `db/migrations/0002_expand_listing_intent_statuses.sql` and run live lifecycle verification against dev database; added executable verifier `apps/web-user/scripts/verify-lifecycle-live.ts` that exercises real service/repository transitions (`draft -> submitted -> approved`) plus review queue inclusion/exclusion checks.
- Impact: Repository now has a repeatable live-verification command path for lifecycle + moderation behavior once DB network resolution is available.
- Tests: Live DB verification blocked in current environment by DNS resolution failure to configured DB host (`getaddrinfo ENOTFOUND` / `could not translate host name`). Local workspace gates remain green; rerun after connectivity restore: `set -a; source .env; psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/migrations/0002_expand_listing_intent_statuses.sql` and `set -a; source .env; pnpm dlx tsx apps/web-user/scripts/verify-lifecycle-live.ts`.

---

## 2026-03-28
- Change type: DB
- Description: Switched `DATABASE_URL` to Supabase transaction pooler endpoint (`aws-1-eu-central-1.pooler.supabase.com:6543`) and cleaned accidental non-env text from `.env`; applied migration `0002_expand_listing_intent_statuses.sql` successfully in real DB.
- Impact: Real environment DB path is now reachable from this runtime; lifecycle status constraint/index migration is applied on the target database.
- Tests: Verified `psql` connectivity (`select 1`), migration apply output (`ALTER TABLE`, `CREATE INDEX`), and live lifecycle script success (`verify-lifecycle-live.ts` passed for a real fixture id).

---

## 2026-03-28
- Change type: Frontend
- Description: Reworked core product UX with a stronger landing + feed experience, including conversion-focused hero, quick metrics, refined filter panel, richer listing cards with status badges, and empty-state CTA.
- Impact: Home route now supports pre-login preview messaging, clearer navigation intent, and denser listing decision context without changing existing API contracts.
- Tests: Ran `pnpm -C apps/web-user typecheck` and `pnpm -C apps/web-user build` successfully after UI refactor.

---

## 2026-03-28
- Change type: Frontend
- Description: Converted `/listings/new` to a 3-step listing creation wizard (Basics -> Pricing -> Review) with per-step validation gates, back/next flow, and final review summary before submit.
- Impact: Listing creation now has a guided conversion path that reduces form drop-off and clarifies required data before API submission.
- Tests: Ran `pnpm -C apps/web-user typecheck` and `pnpm -C apps/web-user build` successfully after wizard implementation.

---

## 2026-03-28
- Change type: Frontend
- Description: Upgraded listing detail route with lifecycle-aware conversion panel and action paths for each status (submit draft, monitor review, share approved, replace rejected), plus refreshed visual styling.
- Impact: Detail page now acts as a decision surface and not only a data readout, improving progression from listing view to next operational action.
- Tests: Ran `pnpm -C apps/web-user typecheck` and `pnpm -C apps/web-user build` successfully after detail-page conversion updates.

---

## 2026-03-28
- Change type: Frontend
- Description: Added richer listing media/trust UX layer: feed cards now include visual media banners and key facts chips; detail view now includes media stack, trust signals, and conversion-readiness facts.
- Impact: Listing discovery and detail pages now present stronger product confidence cues and clearer conversion context without changing backend contracts.
- Tests: Re-ran `pnpm -C apps/web-user typecheck` and `pnpm -C apps/web-user build` successfully.

---

## 2026-03-28
- Change type: Frontend
- Description: Added real listing media support end-to-end: optional `heroImageUrl` and `galleryImageUrls` now accepted in create input, persisted via repository layer, and rendered on feed/detail with visual fallbacks when media is missing.
- Impact: Listing wizard now captures media URLs, cards/detail now use real media assets from stored listing records, and DB migration `0003_add_listing_media_fields.sql` introduces storage columns while remaining backward compatible.
- Tests: Re-ran workspace `pnpm typecheck` and web build `pnpm -C apps/web-user build` successfully.

---

## 2026-03-28
- Change type: DB
- Description: Applied `db/migrations/0003_add_listing_media_fields.sql` in real DB and added live verifier script `apps/web-user/scripts/verify-media-live.ts` to assert media persistence/readback.
- Impact: `listing_intents` now contains `hero_image_url` and `gallery_image_urls`, and live records confirm feed/detail payloads include stored media values.
- Tests: Verified schema columns via `information_schema.columns` and executed live verification successfully (`Live media verification passed for lst_media_1774727237555`). Note: when using `psql`, strip `uselibpqcompat=true` from URL query params because it is Node-pg specific.

---

## 2026-03-28
- Change type: Frontend
- Description: Implemented true client-side file upload for listing media in `/listings/new`: wizard now accepts hero/gallery files, uploads them to Supabase Storage bucket (`NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET`, default `listing-media`), and submits returned URLs in create payload.
- Impact: Media inputs no longer require manual URL entry; upload flow is now first-class and aligned with real user behavior while preserving existing media URL persistence fields.
- Tests: Ran `pnpm -C apps/web-user typecheck` and `pnpm -C apps/web-user build` successfully after upload integration.

---

## 2026-12-21
- Change type: Frontend
- Description: Updated property creation cards, steps, French labels and responsive live summary. Included licensed Lucide SVGs.
- Impact: Displays unit counts and monthly potential by currency. Existing creation flow preserved.
- Tests: Web-manager typecheck and four mixed-use unit tests passed. Reviewed isolated type and mixed-use configuration screens at 390 and 1200 px. No submission.

---

## 2026-12-21
- Type: DB | API | Frontend
- Description: Added building structure, repeated floor configurations, floor distribution and monthly currency totals. Grouped units by numeric floor and enabled separate floor and name edits.
- Impact: Migration 0094 adds nullable properties.upper_floor_count and units.floor_number with assignment guards. No inferred backfill. Apply only after approval and restart web-manager to refresh schema detection. Structured writes require the migration.
- Tests: Web-manager typecheck, targeted create-property and mixed-use-unit-groups tests (20), mocked data-access building-floors tests (2), and diff checks passed. Reviewed mixed-use configuration in isolated desktop and mobile previews. SQL not executed.

---

## 2026-12-21
- Type: Frontend
- Description: Replaced expanded mixed-use forms with compact group cards, optional wizard-only names, duplication, removal and a responsive draft editor.
- Impact: Step 4 reuses existing validation and floor controls. Only confirmed edits change the preview. No persistence changes.
- Tests: Web-manager typecheck and 20 focused creation and mixed-use tests passed. Isolated Chromium checks at 390 and 1200 px verified duplication, cancellation, multi-floor saves, deletion, invalid additions and separate currency totals.

---

## 2026-12-21
- Type: DB
- Description: Applied approved migration 0094_building_floors.sql directly in a transaction against the hosted web-manager database. Migration 0085 was already present.
- Impact: Added nullable building and unit floor columns without backfill. Restarted local web-manager for schema discovery. No deployment.
- Tests: Verified both nullable columns and enabled triggers after commit. No live property creation attempted.

---

## 2026-12-21
- Type: Frontend
- Description: Replaced the web dot loader with branded animated squares and shared circular button spinners. Removed unused wave JSON and CSS.
- Impact: Web-manager, platform and reseller administration, and inherited desktop UI. Preserved skeletons and mobile loaders.
- Tests: Web-manager typecheck, 9 request-brand tests and diff checks passed. Isolated Chromium verified 40/24/16 px sizes, brand and button colours, unique clip IDs, timing and reduced motion.

---

## 2026-12-21
- Type: Frontend
- Description: Shared responsive page gutters, centered forms and settings, container-based workflow columns and full-width management headers across web-manager workspaces.
- Impact: Operator, platform admin, reseller, owner and account layouts. Preserved dedicated print, authentication, public and modal layouts. TSX changes limited to class names.
- Tests: Web-manager typecheck and diff checks passed. Isolated Chromium checks used the property wizard and layout fixtures at 390, 1120 and 1920 px with simulated sidebar widths. No live workflow submissions.

---

## 2026-12-21
- Type: Frontend
- Description: Standardized workspace form controls, Lucide select/search icons, French calendar dates and file selection. Documented conventions in docs/context/web-ui-consistency.md.
- Impact: Operator, platform admin, reseller, owner dashboard and account shells. DateInput keeps ISO values and FileUpload reuses existing handlers. Specialized month, date-time and avatar controls retained.
- Tests: Web-manager typecheck, diff checks, 10 targeted tenant, mixed-use and reporting tests passed. Isolated Chromium at 390 and 820 px checked French entry, ISO values, date constraints, native selection sizing and removal of synthetic files. No storage writes.

---

## 2026-12-22
- Type: Frontend
- Description: Shared button and action-link variants, reusable Lucide icons, menu and icon-only labels, and consistent form footers. Updated the web UI reference.
- Impact: Operator, platform admin, reseller and owner workspaces. Preserved specialized navigation and selection controls, confirmation handlers and loading conditions.
- Tests: Web-manager typecheck and scoped diff checks passed. Isolated Chromium previews at 390 and 820 px checked action sizing, menu opening, disabled actions and horizontal fit. No live submissions.

---

## 2026-12-22
- Type: Frontend
- Description: Standardized web cards, table frames, numeric alignment, tabs, French date display, status badges and empty states. Documented the conventions in docs/context/web-ui-consistency.md.
- Impact: Operator, platform admin, reseller and owner portal views. Preserved report calculations, specialized print layouts, loading branches and access checks.
- Tests: Web-manager typecheck and four targeted finance-reporting and owner-portfolio-view tests passed. Isolated Chromium checks at 390 and 820 px verified responsive rendering, alignment, badges and pagination with synthetic records. No live submissions.

---

## 2026-12-22
- Type: Frontend
- Description: Standardized route and section skeletons, localized pending buttons and menu feedback across operator, admin, reseller and owner screens. Updated docs/context/web-ui-consistency.md to supersede the former default mutation overlay convention.
- Impact: Kept the existing loading SVGs, reserved full-screen feedback for initialization and workspace changes, retained valid table pages on refresh and added recovery for rejected UI requests. Native download and print navigation remains browser-managed.
- Tests: pnpm -C apps/web-manager typecheck and scoped diff checks passed. Targeted Vitest runs passed 10 mixed-use, finance reporting and owner portfolio tests. Isolated Chromium checks at 390 and 820 px used synthetic requests to check duplicate clicks, dimensions, branding, motion preferences, error recovery and pagination on refresh. No live submissions or full regression run.

---

## 2026-12-22
- Type: Frontend
- Description: Hide tenant and operator profile completion at 100% and restore it when incomplete. Apply configured rent and currency once per selected unit in the move-in wizard.
- Impact: Negotiated lease terms survive navigation and same-unit refreshes. Missing or nonpositive rent stays blank. Unavailable multi-unit selections require reselection. No unit pricing or posting changes.
- Tests: Web-manager typecheck and four focused lease tests passed. Isolated Chromium with synthetic profiles, units and mocked submission verified completion visibility, rent defaults, edits, validation, summary and lease-only submission.

---

## 2026-12-22
- Type: Web / Tenant communications
- Description: Send French tenancy confirmation after activation, reuse the existing account and document workflows, and show channel acceptance, skips, failures and targeted retries. Require confirmation for the WhatsApp phone fallback. Hide unpublished downloads.
- Impact: No financial writes, schema or acceptance changes. Signed lease copies are explicitly identified at upload. Configure the server retry secret and approved French WhatsApp templates as documented in docs/tenant-move-in-communications.md. Interrupted sends with unknown outcome require provider verification.
- Tests: Web-manager typecheck and 33 targeted tests passed with mocked notification providers. No real messages, migration, push or deployment.

---

## 2026-12-24
- Type: Frontend (Artisans et services)
- Description: Clarify labels for provider creation, property assignment, removal, and record deletion. Show assignment confirmation after a successful request.
- Impact: Copy and feedback in the five provider panels and modals. Existing requests and permissions are unchanged.
- Tests: Targeted action-label and handler checks, TypeScript, and Git whitespace checks passed.

---

## 2026-12-24
- Type: Frontend (Artisans et services)
- Description: Use one confirmation modal for property assignments from Par bien, Catalogue, and Mes artisans. Creating a private provider remains a separate action.
- Impact: The existing assignment endpoint, property scope, and permissions are unchanged.
- Tests: TypeScript and 15 isolated Chromium assertions passed with mocked requests, covering confirmation, cancellation, duplicate prevention, failures, and private provider creation.

---

## 2026-12-24
- Type: Frontend and French copy
- Description: Prefill the move-in guarantee amount and currency from the selected unit. Keep manual edits until the unit changes. Use « Garantie locative » in French deposit labels and move-in communications.
- Impact: The existing deposit fields, posting logic and CSV field names are unchanged. A legacy default payment note is localized at display time.
- Tests: Web TypeScript, 26 focused tests and 10 isolated Chromium checks with mocked requests passed.

---

## 2026-12-24
- Type: Web UI
- Description: Standardize native selects, searchable record pickers, existing attachment multi-selection and explicit rental-unit confirmation.
- Impact: Scoped data, native form values and existing pagination are preserved. Selection conventions are documented in docs/context/web-ui-consistency.md.
- Tests: Seven targeted tests, 14 isolated Chromium checks, web TypeScript and Git whitespace checks passed.

---

## 2026-12-24
- Type: Web UI
- Description: Center shared animated loaders in the viewport, shell content area or local section according to their scope.
- Impact: Inline and button placement, animation assets, skeletons and maintenance mode are unchanged.
- Tests: TypeScript and 29 positioning assertions per viewport passed in isolated Chromium desktop and 390-pixel layouts. Admin and owner screenshots reviewed.

---

## 2026-12-25
- Type: Transactional email
- Description: Normalize Resend sender configuration to one display name and mailbox, including existing formatted values and brand overrides. Apply the same formatter to demo requests.
- Impact: Haraka and Orbit brand resolution is unchanged. Invalid sender values fail before the provider request.
- Tests: TypeScript and 26 focused tests passed. Resend requests were mocked.

---

## 2026-12-26
- Type: Finance UI
- Description: Simplify Factures and Reçus with shared period and secondary filters, responsive tables and contextual actions. Invoice issuance opens a modal with a scoped read-only draft preview and explicit confirmation.
- Impact: Preview and issuance use the same calculation. Invoice totals remain separate by currency. Ledger posting, receipt history, notification endpoints and maintenance mode are unchanged.
- Tests: TypeScript, 34 focused tests and 18 Chromium checks each at desktop and 390-pixel widths passed. Browser requests were mocked.

---

## 2026-12-26
- Type: Documents workspace and deferred Messages
- Description: Add a searchable document library with categories, expiry, metadata editing, version history, archiving, restoration and per-document delivery. Lease documents appear through existing associations. Defer only the standalone Messages workspace.
- Impact: Apply migration 0095 before deploying the workspace. Existing rows start as active version one and retain their storage keys; no file copies or backfill are required. Older file versions have organization-bound metadata and continue to require authenticated portfolio access. No migration was run. A code rollback can leave the additive schema and history intact.
- Tests: 25 targeted web tests, three repository tests, web TypeScript and 14 isolated Chromium checks each at desktop and 390-pixel widths passed. Storage, sending and database query dependencies were mocked.

---

## 2026-12-26
- Type: Authentication and onboarding navigation
- Description: Show the authenticated account and offer account switching, logout and home navigation during setup. The public account menu uses the brand-scoped workspace destination. Failed login stays on the login form and registration requiring verification stays on signup.
- Impact: Account exit clears the browser session and workspace selectors. Setup drafts resume per account in the current tab. Invitation destinations and maintenance settings are preserved.
- Tests: Web TypeScript, 27 focused tests and isolated desktop and mobile Chromium checks passed with mocked accounts.

---

## 2026-12-27
- Type: Infra
- Description: Restored Mon Espace’s registered iOS bundle ID and verified Apple prefix for invite links. Configured the Play signing SHA-256 as the Android association default with the existing environment override.
- Impact: Initialized Android versionCode at 1 and confirmed the existing iOS buildNumber of 1. Production auto-increment targets 2 for both stores. No build, deployment or submission. Verify both public association responses and any Android override after deployment.
- Tests: Three Android association tests passed. Checked Apple association against Expo config, Xcode project and plist syntax, production payment flag and remote EAS counters.

---

## 2026-12-28
- Type: Bugfix
- Description: Fixed Mon Espace hosted tenant activation for existing Supabase accounts beyond the first Auth page. Production logs showed two HTTP 500 responses after duplicate account creation returned 422 email_exists. Paginate with a timeout and repeated-page protection, recheck concurrent signups, preserve existing passwords and provide safe French guidance for activation failures.
- Impact: Web-manager invitation acceptance and hosted activation page only. Existing token, organization, brand, role and maintenance checks remain in force. Requires a web deployment. No mobile rebuild, deployment or production account writes performed.
- Tests: Reproduced the page-two failure with synthetic users before the fix. Web TypeScript and 27 focused invitation, route, error handling and maintenance tests passed. Read-only checks verified production brand and invitation state and the later-page lookup. Independent security review completed. Physical-device retest pending deployment.

---

## 2026-12-28
- Type: UX
- Description: Unified Mon Espace login, invitation, recovery and password-change forms with the blue door identity, accessible themed password fields, keyboard-aware scrolling and localized feedback. Hosted activation and recovery receive French or English from the app, allow switching languages and open the app after success. Excluded Tawk from invitation and password setup and recovery routes.
- Impact: Mobile and web-manager changes are local. The activation link keeps the token in the fragment. Recovery preserves the fixed callback destination. Existing verified launcher icon files remain unchanged. No build, deployment or submission.
- Tests: Web and mobile TypeScript, 56 targeted web tests and 6 mobile tests passed. Mocked Chromium checks covered 24 hosted and 48 React Native Web layouts at 320, 390 and 430 pixels, French and English, light and dark. Independent security and UI review completed. Native keyboards, OS autofill, app handoff and live Tawk behavior still need device verification.

---

## 2026-12-28
- Type: Mobile
- Description: Prepare Mon Espace 1.0.0 (3) with shared keyboard-aware forms for authentication, profile, account deletion, maintenance requests and payment fields. Keep checkout disabled and verified launcher assets unchanged.
- Impact: Global maintenance disabled through the production admin API. Haraka and Orbit brand flags are off. Existing maintenance messages and security checks preserved.
- Tests: Mobile TypeScript and two focused keyboard geometry tests passed. Reused activation UI checks. Production synthetic activation, original-password login, invitation reuse rejection and cross-brand rejection passed. Both brands returned authorized web session, membership, mobile profile and maintenance data. The checkout endpoint denied payment. Temporary activation data removed.

## 2026-12-29
- Type: Mobile
- Description: Top-align the Mon Espace change-password form using Edit Profile spacing and the same KeyboardForm container.
- Impact: Layout only. Authentication, validation, themes and shared keyboard handling are unchanged.
- Tests: Mobile typecheck with existing Expo route declarations and two keyboard geometry tests passed. React Native Web rendered the French screen in light and dark at four viewport sizes, including reduced-height scrolling. Native keyboard interaction was not tested because the simulator's Expo Go version was incompatible.
