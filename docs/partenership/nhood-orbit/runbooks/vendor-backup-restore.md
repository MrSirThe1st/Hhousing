# Vendor backup / PITR — non-destructive restore runbook

**Backlog:** NHO-2 (Phase 0; folds NHO-61 / NHO-62 disposition pointers)  
**Project ref:** `limhbsmlftgiaqxpoxkf` (existing Supabase project; dedicated env is **not** a prerequisite)  
**Region signal:** `aws-1-eu-central-1` (pooler host)  
**Rule:** Never destroy production. Prefer clone / alternate project / point-in-time into a **new** database. No in-app backup UI (Outside).

---

## 1. Current vendor posture (verified vs unverified)

| Item | Status | Evidence |
|---|---|---|
| Existing Supabase project in use | Verified | Project ref `limhbsmlftgiaqxpoxkf`; pooler `aws-1-eu-central-1.pooler.supabase.com:6543` |
| WAL / archive signals consistent with managed backups | Verified (weak) | Live `wal_level=logical`, `archive_mode=on`, `max_wal_senders=5` (read-only `pg_settings`) |
| PITR enabled + retention window (days) | **Unverified** | Requires Supabase Dashboard → Database → Backups / PITR |
| Daily backups schedule | **Unverified** | Dashboard |
| Vercel deploy/rollback project linkage | **Unverified** | No `.vercel/` link in workspace; `vercel` CLI not installed in Phase 0 session |
| Monitoring / incident alert contacts | **Unverified** | Gap logged as recommended safeguard (NHO-61) |
| Secrets hygiene / rollback pointers | Partial | `.env` not committed; checklist in §4 |

### Ops fill-in (dashboard — required to close NHO-2)

| Field | Value (ops fill) | Date | Operator |
|---|---|---|---|
| Billing plan (Free / Pro / Team / Enterprise) | | | |
| Automatic daily backups? (Y/N) | | | |
| Daily backup retention (days) | | | |
| Last successful backup timestamp | | | |
| PITR enabled? (Y/N) | | | |
| PITR retention (days) | | | |
| Earliest / latest restore points | | | |
| Evidence (screenshot paths / ticket IDs) | | | |

**Vendor defaults (reference only — not this project’s status):** Free may have no automatic backups; Pro daily ~7 days; Team ~14; Enterprise up to ~30; PITR is plan/add-on dependent. Confirm actual settings for `limhbsmlftgiaqxpoxkf` above.

---

## 2. Non-destructive restore drill

### Goal
Prove recovery without overwriting the live project.

### Allowed methods
1. **Preferred A — Logical dump dry-run:** dump to a private non-git path; optionally restore into throwaway local Postgres or a **new** empty Supabase project; never apply to production.
2. **Preferred B — Vendor UI restore to new project:** Dashboard → Backups / PITR → restore target = **new project** (preserve current data).
3. Walkthrough with screenshots only if clone/dump tooling is unavailable — still record evidence pack entry.

### Forbidden
- Restore-in-place over `limhbsmlftgiaqxpoxkf`
- `DROP DATABASE`, org wipe scripts
- `pnpm seed:demo:wipe` / `seed:demo:refresh` (destructive demo tools — **not** a recovery drill)
- Deleting storage objects as a “test”
- Committing dumps, service role keys, or DB URLs
- Repointing production Vercel env at a drill project

### Drill steps (operator) — method B sketch

1. Open Supabase Dashboard for project `limhbsmlftgiaqxpoxkf`.
2. Complete §1 fill-in (plan, PITR, retention, last backup).
3. Choose restore destination = **new project**. Do **not** overwrite current project.
4. Restore a recent PITR timestamp or daily backup into the clone.
5. Smoke-check on the **clone only**:
   - `select count(*) from organizations;`
   - Storage buckets list (`documents`, `maintenance-photos`, `listing-media`)
   - Auth users exist (count only)
6. Capture screenshots / notes into the acceptance evidence pack (scenario 10).
7. Tear down the **clone** project when done (not production).

### Drill evidence log

| Field | Value |
|---|---|
| Date / operator (Africa/Lubumbashi) | |
| Method (A dump / B new-project restore) | |
| Source backup or dump id | |
| Alternate target project ref (if any) | |
| Verification queries + counts | |
| Production untouched confirmation (Y) | |
| Artifacts location (non-git) | |

---

## 3. Application data notes (for restore awareness)

- Authoritative app data path uses `pg` via `DATABASE_URL` (BFF), not client Data API CRUD.
- Storage objects live in Supabase Storage (`documents` public, `maintenance-photos` public, `listing-media` private) — DB-only restore does **not** restore files; plan Storage copy separately if attachments matter.
- Auth is Supabase Auth — include Auth if users must remain login-capable after restore.

---

## 4. Vercel deploy / rollback / secrets (NHO-62)

### Deploy
- App: Next.js `apps/web-manager` on Vercel.
- Crons: `apps/web-manager/vercel.json` (auth via `CRON_SECRET`).
- No repository GitHub Actions CI observed — treat Vercel Git integration as deploy path until CI is added.

### Rollback (non-DB)
1. Vercel → Project → Deployments → **Instant Rollback** / promote prior production deployment.
2. Instant Rollback does **not** rebuild env vars and does **not** undo database/ledger/payment rows.
3. After rollback, confirm `NEXT_PUBLIC_SUPABASE_URL` still points at intended project ref.
4. If a bad release wrote irreversible data, use §2 (DB restore to alternate target) — do not assume Instant Rollback undoes money movement.

### Secrets hygiene checklist
- [ ] No `.env` / service role / DB URLs committed (`.gitignore`; use `.env.example` only)
- [ ] Production secrets live in Vercel + Supabase dashboards, not in chat/docs
- [ ] Rotation pointers: Supabase keys, `CRON_SECRET`, Resend, WhatsApp, PawaPay, PostHog, Tawk — rotate in vendor UIs, update Vercel envs, redeploy
- [ ] Encryption-at-rest: vendor default; record dashboard confirmation date: ________

---

## 5. Monitoring / incident alerts (NHO-61 — recommended safeguard)

| Channel | Contact / destination | Enabled? | Status |
|---|---|---|---|
| PostHog exception capture | Product telemetry (`instrumentation-client.ts`, `posthog-server.ts`, `global-error.tsx`) | Code verified | Not uptime monitoring |
| Supabase project incident notifications | | | **Unverified** — gap |
| Vercel deployment / downtime alerts | | | **Unverified** — gap |
| Human on-call / email / Slack | | | **Unverified** — gap |

Do **not** build an in-app monitoring product (locked L8). Empty contact rows = recommended safeguard gap until ops fills them.

---

## 6. NHO-2 acceptance sign-off

| Criterion | Met? | Evidence |
|---|---|---|
| Runbook exists in partnership docs | **Yes** | this file |
| Non-destructive drill recorded | Pending | §2 evidence log |
| Backup retention window noted for this project | Pending | §1 fill-in |
| Monitoring/alert contacts noted **or** safeguard gap logged | **Partial** | gaps logged; contacts empty |

**Phase 0 status:** Partial — runbook + WAL signals done; dashboard retention + live drill + alert contacts remain ops/Marc.

**QA reviewer:** ________ **Date:** ________  
**Ops completer:** ________ **Date:** ________
