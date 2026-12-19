# Phase 5 — Operational workflows (evidence)

**Status:** Migrations `0085`, `0086`, `0087`, and `0088` are applied on project `limhbsmlftgiaqxpoxkf`. Application `e15977c` is deployed. The failed production smoke checks were repeated after that deploy. Manual acceptance is still open because the authorized Orbit operator messaging check could not be signed in.  
**Date:** 2026-12-19  
**Constraints:** Platform maintenance stayed enabled. The Orbit demonstration seed was not run. Phase 6 was not started. Phase 4 and 4B manual acceptance stays open.

## Project identity

| Check | Result |
|---|---|
| Pooler host | `aws-1-eu-central-1.pooler.supabase.com` |
| Database | `postgres` |
| Project ref from pooler user | `limhbsmlftgiaqxpoxkf` |
| Project ref from public Supabase URL | `limhbsmlftgiaqxpoxkf` |
| Documented Hhousing project | `limhbsmlftgiaqxpoxkf` |

## Backup

| Artifact | Result |
|---|---|
| Server | Postgres 17.6, `wal_level=logical`, `archive_mode=on` |
| Schema dump | `/tmp/hhousing-phase5-pre-0085-schema.sql` (209,217 bytes) |
| Data dump | `/tmp/hhousing-phase5-pre-0085-data.dump` (487,673 bytes, custom format) |
| Restore check | Disposable Postgres 17: 19 organizations, 1,157 ledger entries, 10 invoices, 897 payments, ledger sum `1227650708.11` |
| Vendor PITR window | Still unverified (NHO-2) |

Rollback SQL is in `14-PHASE5_AUDIT.md`. It drops the new policies, the import tables, and the `use_class` columns. It does not restore a dropped column's future edits. The data dump is the recoverable copy of the pre-change rows.

## Migration `0085`–`0087`

Applied in one transaction, in order: `0085_property_unit_use_class.sql`, `0086_data_import_batches.sql`, `0087_maintenance_photo_org_prefix.sql`.

| Check after commit | Result |
|---|---|
| Organizations | 19 |
| Ledger entries | 1,157 |
| Ledger amount sum | `1227650708.11` |
| Invoices | 10 |
| Payments | 897 |
| Properties / units | 34 / 151, all `use_class` `residential` |
| Import batches / keys | 0 / 0 |
| Storage policies | insert, select, update, delete for `{organization}/maintenance/{user}/...`, plus legacy owner read |
| `global_maintenance_enabled` | true |

## Credential rotation

An earlier Supabase CLI dry-run printed the database password into the local command log. A search of the local terminal and transcript files found no remaining `PGPASSWORD=` line to redact. Rotation was not performed: this machine has no Supabase management token and no Vercel project link. The password must be rotated in the Supabase dashboard for project `limhbsmlftgiaqxpoxkf`, then `DATABASE_URL` must be updated in Vercel and in the local env files, and connectivity must be checked. The password is not written here.

## Deploy

| Item | Result |
|---|---|
| Commit | `859ec31` — Ship Phase 5 operations after the production schema apply |
| Method | `git push origin main` → Vercel |
| Vercel status | success, "Deployment has completed" |
| Maintenance after deploy | Global checkbox remains on. Brand rows for Haraka and Orbit stay normal. Last global update is still 16/12/2026 09:35:05 |

## Maintenance bypass (`0088`)

`0083` created `maintenance_bypass_select_own` and a restrictive `FOR ALL` deny. `FOR ALL` includes `SELECT`, and a restrictive policy is combined with `AND`, so the signed-in user received an empty allowlist and stayed on the maintenance screen.

`0088_maintenance_bypass_select_own.sql` was prepared, checked on disposable Postgres, and reviewed. Security review approved it with no blocking finding. The isolated script printed `BYPASS_POLICY_OK` on 2026-12-19: `0083` hid the caller's own row; after `0088` the caller read only that row; another user and `anon` read none; authenticated insert, update, and delete were denied; the table owner could still update a note.

The migration was then applied to `limhbsmlftgiaqxpoxkf` in one transaction. Production policies are now permissive `SELECT` `maintenance_bypass_select_own` and restrictive `INSERT`, `UPDATE`, and `DELETE` denies for `authenticated`. The allowlist still has 15 rows. The sync script continues to manage the allowlist as the table owner. `landlord1@seed.demo` is not a platform admin. Bypass did not add an organization membership, and `/api/admin/maintenance` returned 403 for that landlord.

Authenticated checks on production: `landlord1` reads only their own row, `landlord2` reads only their own row, insert is denied with `42501`, and update and delete affect 0 rows. A non-bypass user sees no row.

## Production smoke

| Check | Result |
|---|---|
| Anonymous Haraka home and dashboard | Maintenance screen |
| Anonymous Orbit home (`orbit-demo.harakaproperty.com`) | Maintenance screen |
| Haraka and Orbit `/login` | Reachable. Both pages include a password field. The Orbit page source includes the Orbit brand |
| `landlord1@seed.demo` on Haraka | Reached `/dashboard` for `seed_org_01`. Admin API 403. `seed_org_02` property `seed_prp_0010` returned 404 |
| Mixed-use property and unit | Created `prp_1797663446398_37la0t0w_64aw` as `mixed_use` and unit `unt_1797663446398_hh8o12ti_45z5` as `retail` |
| CSV import | `phase5-smoke-20261219-a` committed: 1 property, 1 unit, 1 tenant, 1 lease, 1 receivable, 1 deposit. Replay returned the stored report |
| Opening balances | Issued invoice `inv_5486fb5ffdf443ba998b12e58e3f4743` for USD 25, unpaid. Deposit payment posted a CDF 10 `deposit_received` liability. The import key stored a different invoice id, `inv_1797663454022_vs7wr1cu_jgeq`, which does not exist |
| Opening receivable collection | Payment `pay_1797663502012_h62x7rvf_nak5` stayed `pending`. Mark-paid returned HTTP 500 `Ledger posting failed after payment mark paid`. Invoice `amount_paid` stayed `0.00` |
| Portability export | HTTP 500 `DOCUMENT_PATH_MISSING:seed_doc_000001`. That document stores an `https` URL that is not a documents-bucket object path. 26 of 27 `seed_org_01` documents use `https` URLs. No ZIP was returned |
| Cross-organization isolation | `landlord1` could not read the `seed_org_02` property. A foreign tenant id on conversation create returned 404 |
| Maintenance photo and resolution | Tenant JWT uploaded `seed_org_01/maintenance/{user}/…-smoke.jpg`. Mobile create returned maintenance 503 because middleware reads the cookie session, not the Bearer token. The Haraka operator attached that object to `mnt_1797664001183_eefnajhn_kkn5`. The detail page showed a signed photo. The request was resolved |
| Tasks, calendar, messaging | Conversation create returned 201. Calendar create returned 201. The tasks tab listed system tasks, and the operator UI created manual task `tsk_1797663865515_m9bnt28y_5a7c`. `GET /api/tasks` on Haraka returned HTTP 500 with an empty body after about 12 seconds |
| Orbit operator access | `reseller3@seed.demo` reached `/reseller` and, in operator mode, `/dashboard` for `org_nhood_operating_synthetic`. Tasks, calendar, and maintenance lists returned 200. Messages and the Haraka property returned 403 `No team functions assigned`. Admin API returned 403. The operating organization still has 0 properties. The demonstration seed was not run |
| Financial totals after smoke | 19 organizations, 1,159 ledger entries, 11 invoices, 899 payments, 36 properties, 153 units. The two new ledger rows are the imported USD rent charge and the CDF deposit liability |
| `global_maintenance_enabled` | true |
| Orbit demonstration seed | Not run |

## Smoke-fix diagnosis

The isolated database collection check passed because that Postgres was writable and the test allocated with an explicit period. Production `PATCH` mark-paid returned HTTP 500 because a leaked transaction-pooler `default_transaction_read_only=on` made the payment update fail, and the API reported every transactional failure as a ledger error. After the pooler sessions were reset, a rolled-back replay could mark the payment paid, but allocation with a null `charge_period` left invoice `inv_5486fb5ffdf443ba998b12e58e3f4743` unmatched. The same payment due date `2026-12-05` matches invoice period `2026-12`.

`seed_doc_000001` stores an `https://seed.demo/...` URL. That is invalid synthetic data, not a supported historical storage format. Production documents: 52 total, 47 synthetic `https://seed.demo/...` URLs, 4 documents-bucket URLs, 1 raw path, 0 traversal paths.

Haraka `GET /api/tasks` previously returned an empty HTTP 500 while `syncSystemTasks` wrote reminder rows. After the pooler reset, the same route returned 200. Dashboard reads had succeeded because they skip that sync.

## Smoke-fix deploy

| Item | Result |
|---|---|
| Commit | `e15977c` — Fix Phase 5 collection, export, tasks, and mobile maintenance bypass |
| Also recorded | `0088_maintenance_bypass_select_own.sql` and `verify-0088-bypass-policies.mjs` |
| Method | `git push origin main` → Vercel |
| Vercel status | success, "Deployment has completed" |
| Reviews | Security approved the Bearer, export, task-error, `0088`, and finance follow-up changes. Finance approved deposit skip, due-date period matching, and read-write finance transactions. QA approved with the residuals below. |
| Maintenance after deploy | `global_maintenance_enabled` true |

## Production re-smoke after `e15977c`

| Check | Result |
|---|---|
| Opening receivable collection | `PATCH` of `pay_1797663502012_h62x7rvf_nak5` returned 200. Payment status `paid`, paid date `2026-12-19`. Invoice `inv_5486fb5ffdf443ba998b12e58e3f4743` is `paid` with `amount_paid` `25.00`. One `tenant_payment` credit of USD 25 and one invoice application of 25.00 |
| Duplicate mark-paid | Second `PATCH` returned 200. Ledger credit count stayed 1 and invoice `amount_paid` stayed `25.00` |
| Portability export | HTTP 200 ZIP for `seed_org_01`. Manifest listed 27 documents, withheld 26 as `document_path_missing`, including `seed_doc_000001`. Included one organization document file and the organization-scoped maintenance photo. Unsafe and cross-organization rejection is unchanged in code and tests |
| Tasks | `GET /api/tasks` returned 200 with 50 open system reminders. Create returned 201 for `tsk_1797667889459_qnragtr7_cwuf`; complete returned `done`. Reminder `updated_at` refreshed. The earlier manual task `tsk_1797663865515_m9bnt28y_5a7c` remains open and is outside the 50-row list page |
| Mobile Bearer bypass | `tenant1@seed.demo` Bearer `GET /api/mobile/lease` and `GET /api/mobile/maintenance` returned 200. The same token on `/api/mobile/messages/conversations` returned 403 `FEATURE_DISABLED`. `tenant4@seed.demo`, a forged token, and no token stayed 503. The Bearer token did not open `/api/tasks` |
| Operator authorization | `landlord1@seed.demo` reached `/dashboard`. `/api/admin/maintenance` returned 403 |
| Orbit messaging RBAC | `reseller3@seed.demo` `GET /api/messages/conversations` returned 403 `No team functions assigned`. That operator is `property_manager` with zero `member_functions` and is not the account owner. Tasks on the same session returned 200. Messaging RBAC was not changed |
| Authorized Orbit operator | `marcilungambuyu+orbit-reseller@gmail.com` is the other operating membership, also with zero team functions. Account-owner resolution treats that membership as the founding operator when timestamps tie. Login was not completed: the alias password is not the seed password and was not available in this session |
| Anonymous hosts | Haraka and Orbit still show the maintenance screen |
| Financial totals after collection | 19 organizations, 1,160 ledger entries, 11 invoices, 899 payments |
| `global_maintenance_enabled` | true |
| Orbit demonstration seed | Not run |

## Verification

Focused vitest including the isolated Phase 5 database file: 28 passed. data-access vitest: 51 passed. `pnpm lint`, `pnpm typecheck`, and `pnpm build` passed. Full web-manager suite: 423 passed, 10 failed, 4 skipped. The 10 failures are the documented pre-existing ones. Isolated tests skip in the default suite unless `PHASE5_ISOLATED_DATABASE_URL` is set.

Residuals: due-date month matching collects an opening invoice only when that month equals the invoice period. `listTasks` returns at most 50 rows, so a manual task can be absent from the API page. Ordinary repository writes still depend on a writable pooler session; finance transactions now force read-write. PawaPay finalize is still not one database transaction.

## Not done

- Authorized Orbit operator messaging login
- Orbit demonstration seed on production
- Phase 6
- Turning maintenance mode off
- Permanent landlord-deletion redesign
- Database password rotation
- Manual Phase 5 acceptance
