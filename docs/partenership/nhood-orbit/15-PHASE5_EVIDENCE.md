# Phase 5 — Operational workflows (evidence)

**Status:** Migrations `0085`, `0086`, and `0087` applied on project `limhbsmlftgiaqxpoxkf`. Application deploy follows this record. Manual acceptance is still open.  
**Date:** 2026-12-18  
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

## Migration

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

## Production smoke

| Check | Result |
|---|---|
| Anonymous Haraka home and dashboard | Maintenance screen |
| Anonymous Orbit home (`orbit-demo.harakaproperty.com`) | Maintenance screen |
| Haraka and Orbit `/login` | Reachable. Orbit page source includes the Orbit brand |
| `landlord1@seed.demo` sign-in | Session created. Memberships readable. Dashboard stayed on the maintenance screen |
| Bypass cause | `maintenance_bypass_select_own` allows the caller's row, and a restrictive `FOR ALL` policy uses `false`. The signed-in user receives an empty bypass list, so the gate does not open. This policy was not part of `0085`–`0087` |
| `admin@seed.demo` | Reached `/admin`. Organizations shown: 19. `/api/admin/maintenance` reports global maintenance enabled |
| Import, export, tasks, messages as platform admin | HTTP 403 "Platform admins must use the admin console", not the maintenance 503. The routes are deployed. An operator session could not pass the gate |
| Financial totals | Unchanged from the pre-apply check |
| Orbit demonstration seed | Not run |

## Not done

- Orbit demonstration seed on production
- Phase 6
- Turning maintenance mode off
- Permanent landlord-deletion redesign
