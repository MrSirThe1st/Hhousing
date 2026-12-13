# Phase 1 — Security and authorization evidence

**Implemented:** 2026-12-12  
**Operational readiness:** 2026-12-13  
**Deployed / migrated:** 2026-12-13 (Africa/Lubumbashi afternoon)  
**Workspace:** `/Users/marcim/Hhousing`  
**Production commit:** `fbb656c` on `main` → `origin/main` (Vercel production picked up deploy)

NHO-2 remains **Partial**. MFA / rate limiting remain **Outside**. Phase 2 not started.

---

## Status summary

| ID | Status | Notes |
|---|---|---|
| NHO-40 | **Deployed + migrated** | `documents` private; auth downloads live; legacy media signed on public pages |
| NHO-41 | **Deployed + migrated** | `maintenance-photos` private; signed rewrite paths live |
| NHO-42 | **Done** | IDOR suite + payment/expense SQL org joins shipped |
| NHO-55 | **Deployed code; env partial** | WhatsApp HMAC live; **`WHATSAPP_APP_SECRET` must be set in Vercel** (see blockers) |

---

## Pre-flight (runbook §A–safeguards)

| Check | Result |
|---|---|
| Recent backup / recovery posture | **Partial confirm:** live `wal_level=logical`, `archive_mode=on`, `max_wal_senders=5`. Dashboard PITR retention / last backup timestamp still **unverified** (NHO-2 Partial). Storage flips are reversible via `public=true` (documented rollback). |
| Migration runner order | Added `apps/web-manager/scripts/apply-ordered-storage-migrations.mjs` enforcing **`0069 → 0067 → 0068`**. Hardcoded single-file `apply-migration.js` is **not** used for this sequence. |
| `public-media` before app deploy | **Applied `0069` first**; confirmed `public-media public=true` before relying on new upload paths. |
| Legacy media after private docs | Confirmed: anonymous public CDN GET → **400**; service-role / app signed URLs → **200** for legacy branding & listing objects under `documents`. |

### Rollback procedure (executed only if critical failure)

1. **0067:** `update storage.buckets set public = true where id = 'documents';`
2. **0068:** `update storage.buckets set public = true where id = 'maintenance-photos';` + restore public SELECT policy if needed
3. **0069:** leave `public-media` in place unless unused
4. App may remain deployed; optional Vercel rollback to prior deployment

---

## Migration execution (actual)

| Step | Action | Result | Time (session) |
|---|---|---|---|
| Discover live state | Query `storage.buckets` | `documents` & `maintenance-photos` already `public=false`; `public-media` missing | Pre-apply |
| `0069` | `node …/apply-ordered-storage-migrations.mjs 0069` | **OK** — `public-media public=true` | Applied |
| Deploy app | `git push origin main` (`fbb656c`) | Vercel production updated (HMAC route live) | Applied |
| `0067` | re-apply idempotent | **OK** — remains private; org-prefix policies synced | Applied |
| `0068` | re-apply idempotent | **OK** — remains private; tenant folder SELECT present | Applied |

**Note:** Live project already had private `documents` / `maintenance-photos` before this session (prior manual apply). This run **confirmed**, **synced policies**, and **added `0069`**.

---

## Environment / WhatsApp secret

| Item | Result |
|---|---|
| `WHATSAPP_APP_SECRET` in local env / agent secrets | **Unavailable** |
| Vercel CLI / token for `vercel env add` | **Unavailable** (CLI hung on auth; no `VERCEL_TOKEN`) |
| Production behaviour after deploy | Unsigned WhatsApp POST → **401 Invalid signature** (fail-closed). With secret missing in Vercel, **legitimate Meta POSTs will also 401** until the secret is configured. |

### Manual action required (Marc / ops)

1. In Vercel → Project → Settings → Environment Variables (Production + Preview):
   - Add **`WHATSAPP_APP_SECRET`** = Meta App → Settings → Basic → **App Secret**
2. Redeploy (or wait for restart) so the runtime picks it up.
3. Smoke: Meta webhook delivery succeeds; unsigned POST still 401.

**Do not commit the secret. Do not paste it into docs or chat.**

---

## Post-deploy smoke results

| Check | Expect | Actual |
|---|---|---|
| Unauth `GET /api/documents/{id}/file` | Deny | **401** `UNAUTHORIZED` |
| Unauth `GET /api/mobile/documents/{id}/file` | Deny | **401** `UNAUTHORIZED` |
| Sensitive doc anonymous public CDN | Fail | **400** |
| Legacy logo anonymous public CDN | Fail | **400** |
| Legacy logo / listing media via signed URL | Succeed | **200** (service-role + marketplace HTML signed `object/sign/...`) |
| Marketplace / listing pages | Up | **200**; images use signed URLs for private `documents` objects |
| `public-media` anonymous read | Succeed | Probe PNG upload → public GET **200** |
| New marketing uploads target | `public-media` | Code paths deployed (org logo, listing, property, avatars, portraits) |
| Maintenance-photos public CDN | Fail | Bucket `public=false`; no public SELECT |
| WhatsApp POST unsigned / bad sig | Reject | **401** |
| WhatsApp POST valid Meta HMAC | Accept | **Blocked** until `WHATSAPP_APP_SECRET` set in Vercel |
| Operator/tenant authorized download with real session | Succeed | **Not session-smoked** (no operator cookie in this run). Service-role signed download of real objects **200**; BFF unauth deny verified. |
| Cross-org IDOR | Deny | Covered by automated suite in deploy commit |
| Core site `/`, `/marketplace`, `/login` | Up | **200**; `/dashboard` **307** (auth redirect) |

---

## Outstanding

1. **Set `WHATSAPP_APP_SECRET` in Vercel** (critical for WhatsApp delivery webhooks).
2. Optional operator login smoke: open a real document via UI “Ouvrir”; upload logo to `public-media`; view maintenance photos signed.
3. NHO-2 dashboard PITR retention + clone drill (unchanged Partial).
4. Phase 2 not authorized.

**Stop:** do not begin Phase 2 without Marc approval.
