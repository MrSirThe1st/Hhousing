# Phase 1 — Storage privatisation deploy sequence

**Do not execute migrations or production config changes without Marc approval.**

## Goal

Make `documents` and `maintenance-photos` private without breaking:
- Core document downloads
- Org logos / listing / property photos
- Maintenance photo viewing
- WhatsApp webhook authenticity (`WHATSAPP_APP_SECRET`)

## Asset classes

| Class | Bucket | Access |
|---|---|---|
| Sensitive docs (leases, IDs, receipts) | `documents` | Private; `/api/documents/{id}/file` + mobile file route |
| Marketing media (logos, property/listing photos, avatars, portraits) | `public-media` | **Public** CDN |
| Legacy marketing still under `documents` | `documents` | Signed via `resolveDisplayMediaUrl` until re-uploaded |
| Maintenance photos | `maintenance-photos` | Private; signed rewrite on API/SSR |

## Ordered sequence

### A. Pre-flight (no live changes)

1. Confirm app build includes Phase 1 code (auth downloads, public-media uploads, photo path validation, WhatsApp HMAC).
2. Confirm `WHATSAPP_APP_SECRET` value matches Meta app secret (dashboard → App settings → Basic).
3. Confirm `SUPABASE_SERVICE_ROLE_KEY` and `NEXT_PUBLIC_SUPABASE_URL` are set in the deploy target (required for signed URLs).

### B. Environment configuration (Marc approve)

1. Set **`WHATSAPP_APP_SECRET`** in Vercel (Preview + Production) to the Meta app secret.
2. Redeploy / restart so webhook signature verification is active.
3. Smoke: unsigned WhatsApp POST → 401/403; signed POST → processed.

### C. Deploy application first

1. Deploy web-manager (and publish mobile build if tenants upload maintenance photos from a store build that stores paths).
2. Smoke without Storage flips:
   - Open a Core document via UI “Ouvrir” (`/api/documents/.../file`).
   - Upload a logo / listing image (should target `public-media` once 0069 exists; until then uploads may fail if bucket missing — apply 0069 before relying on new uploads).
   - Create maintenance request with photo path; list shows signed URLs.

### D. Apply Storage migrations (Marc approve) — order matters

1. **`0069_public_media_bucket.sql`** — create public `public-media` bucket + policies.
2. **`0067_documents_bucket_private_signed_access.sql`** — privatize `documents`.
3. **`0068_maintenance_photos_private_signed_access.sql`** — privatize `maintenance-photos`.

Suggested approach: apply via approved migration runner or Supabase SQL editor on the target project. Record time + operator.

### E. Post-migration verification

| Check | Expect |
|---|---|
| `HEAD` anonymous public URL on a sensitive `documents` object | Fail (401/403/404) |
| Operator opens document via `/api/documents/{id}/file` | 302 → short-lived signed URL → file loads |
| Tenant opens mobile document file route | Same |
| Org logo / listing images (new uploads on `public-media`) | Load anonymously |
| Legacy logo/property URL still pointing at `documents` | Loads via signed resolve on listing/org/email paths |
| Maintenance photo unauth public URL | Fail |
| Maintenance detail (operator + mobile) | Images load via signed rewrite |
| WhatsApp POST without signature | Rejected |
| WhatsApp POST with valid `X-Hub-Signature-256` | Accepted |

### F. Rollback notes

- **0067 rollback:** `update storage.buckets set public = true where id = 'documents';` (+ restore public select policy if historically present).
- **0068 rollback:** re-set `public = true` and recreate `"Public read access for maintenance photos"`.
- **0069 rollback:** delete objects then bucket only if unused; otherwise leave public-media in place.
- App can remain deployed during rollback; public CDN resumes for privatized buckets.

## Explicit non-actions in this runbook

- No Phase 2 finance work.
- No MFA / rate limiting.
- NHO-2 PITR drill remains Partial and separate.
