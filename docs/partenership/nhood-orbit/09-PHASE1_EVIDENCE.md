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
| NHO-40 | **Closed (prod)** | Docs private; `0070` **applied** — org/self-scoped `public-media` writes verified |
| NHO-41 | **Closed (prod)** | `maintenance-photos` private; signed rewrite paths live |
| NHO-42 | **Closed** | IDOR suite + payment/expense SQL org joins shipped |
| NHO-55 | **Closed code; WhatsApp secret deferred** | HMAC preserved; Meta App Secret not yet available |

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
| HMAC validation in app | **Preserved** (`verifyWhatsAppAppSecretSignature`; unsigned/bad → 401) |
| Official Meta App Secret | **Not yet available** (2026-12-14) |
| Vercel `WHATSAPP_APP_SECRET` | **Deferred** until Meta provides the secret — do not invent placeholders |
| Production behaviour meanwhile | All WhatsApp POSTs reject (fail-closed) including Meta — expected until secret is configured |

### Pending configuration (when Meta App Secret is available)

1. Set **`WHATSAPP_APP_SECRET`** in Vercel (Production + Preview) to the Meta App Secret.
2. Redeploy / restart.
3. Smoke: Meta-signed POST succeeds; unsigned still 401.

**Do not commit the secret. Do not paste it into docs or chat.**

---

## public-media probe investigation (2026-12-14)

### Clarification of prior “anonymous upload 200”

| Step | Credential | Result |
|---|---|---|
| Phase 1 probe **upload** | **`SUPABASE_SERVICE_ROLE_KEY`** (privileged; bypasses RLS) | Succeeded |
| Phase 1 probe **public GET** | None (CDN public URL) | **200** — intentional for public bucket |

**Not** an anonymous upload. Service-role upload + anonymous read was misread as anon write.

### Live policy audit (`storage.objects` / `public-media`)

| Policy | Cmd | Roles | Scope |
|---|---|---|---|
| `public_media_public_select` | SELECT | `{public}` | Entire bucket (CDN read — intentional) |
| `public_media_authenticated_insert` | INSERT | `{authenticated}` | **Any path** in bucket |
| `public_media_authenticated_update` | UPDATE | `{authenticated}` | **Any path** in bucket |
| `public_media_authenticated_delete` | DELETE | `{authenticated}` | **Any path** in bucket |

### Verified live behaviour

| Actor | Operation | Result |
|---|---|---|
| Anon (publishable key, no session) | INSERT / upsert | **Denied** (RLS) |
| Anon | DELETE | No-op (object remains; empty remove result) |
| Anon | Public CDN GET | **200** |
| Authenticated (any membership) | INSERT/UPDATE/DELETE any org path | **Allowed by current policies** — **confirmed vulnerability** |

### Corrective action applied (2026-12-14)

- Migration `0070_public_media_org_scoped_write_policies.sql` **applied** to project `limhbsmlftgiaqxpoxkf`.
- Live policies now: `public_media_authenticated_{insert,update,delete}_org_or_self` + `public_media_public_select`.

### Post-0070 verification

| Check | Result |
|---|---|
| Anon public-media GET | **200** |
| Anon upload / upsert | **DENIED** |
| Auth user upload under own org + allowed category | **ALLOWED** |
| Auth user upload under other org | **DENIED** |
| Auth user upload bad category (`secrets`) | **DENIED** |
| Auth user delete other org object | **DENIED** (object remains) |
| Auth user own avatar path | **ALLOWED** |
| Auth user other user avatar | **DENIED** |
| Marketplace page + signed listing images | **200** |
| Legacy logo public CDN | **400** (private docs); signed **200** |
| Listing detail page | **200** |
| Vitest `documents-storage.test.ts` | **5 passed** |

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

## Phase 1 closure (2026-12-14)

Phase 1 security/storage work is **closed** for Core pilot purposes.

### Outstanding (documented; do not block Phase 1 closure)

1. **WhatsApp:** set `WHATSAPP_APP_SECRET` in Vercel when Meta App Secret is available (HMAC already live; fail-closed until then).
2. **NHO-2:** dashboard PITR retention window + non-destructive clone restore drill still **Partial**.
3. Optional operator UI smoke: logo/avatar upload through web-manager forms (API/Storage policy path already verified).

**Stop:** do not begin Phase 2 without Marc approval.
