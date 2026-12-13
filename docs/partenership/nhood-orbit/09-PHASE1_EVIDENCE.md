# Phase 1 — Security and authorization evidence

**Executed:** 2026-12-12 (implementation) · **Operational readiness:** 2026-12-13  
**Workspace:** `/Users/marcim/Hhousing`  
**Gate:** Marc approved Phase 1 application code. **Migrations / live Storage / production config not applied** — separate approval required.

NHO-2 remains **Partial**. MFA (NHO-56) and rate limiting (REQ-API-03) remain **Outside**.

---

## Status summary

| ID | Status | Notes |
|---|---|---|
| NHO-40 | **Code + media compatibility ready — blocked on Marc Storage approval** | Auth downloads + `public-media` split + legacy signed display |
| NHO-42 | **Done** | IDOR suite + createPayment/createExpense SQL org joins |
| NHO-41 | **Remediate ready — blocked on Marc Storage approval** | Path uploads + signed rewrite; `parsePhotoUrls` accepts paths |
| NHO-55 | **Done** | RBAC / units / WhatsApp HMAC |

**Operational completeness:** Application code is ready for deploy. Storage flips (`0069` → `0067` → `0068`) and `WHATSAPP_APP_SECRET` still need Marc approval + execution. See `runbooks/phase1-storage-deploy-sequence.md`.

---

## Bucket consumer audit (2026-12-13)

| Asset class | Bucket (target) | Sensitivity | Access after privatisation |
|---|---|---|---|
| Lease/ID/receipt documents | `documents` | Sensitive | Auth `/file` routes + service-role sign/download |
| Org logos, property photos, listing media, avatars, tenant/owner portraits | `public-media` | Intentional public / marketing | Public CDN (`getPublicUrl`) |
| Legacy marketing still stored under `documents` | `documents` | Was public | `resolveDisplayMediaUrl` → signed URL |
| Maintenance photos | `maintenance-photos` | Sensitive | Signed rewrite on operator/mobile APIs + SSR |

Upload writers for marketing media now target **`public-media`** (requires applying `0069` before new uploads succeed against that bucket).

---

## NHO-40 — Private documents + authorized downloads

### Implementation
- Path helpers: `lib/storage/documents-storage-paths.ts` (+ `PUBLIC_MEDIA_BUCKET`)
- Service-role signed URL / download: `documents-storage.ts`
- Display resolver for mixed legacy/public refs: `lib/storage/public-media.ts`
- Browser public uploads: `lib/storage/upload-public-media-browser.ts`
- Operator/tenant download routes unchanged in shape; UIs use auth hrefs; new docs store paths
- Email logos resolved at send time; listing/marketplace/org API resolve display URLs
- Migrations prepared (not applied): `0069` (public-media), `0067` (documents private)

### Manual / blocked
1. Approve + apply **`0069` then `0067`** (after app deploy).
2. Post-migration smoke per deploy runbook.

---

## NHO-42 — Two-org IDOR + create FK hardening

### Discovery / decision
- No confirmed cross-org BFF IDOR.
- App-layer portfolio checks were present for payment/expense creates; SQL lacked parent-org joins → **implemented** defense-in-depth.

### Implementation
- Suite: `api/security/org-idor.test.ts` + P0 `[id]` route cross-org 404 tests
- `createPayment`: `INSERT … SELECT FROM leases` with org + tenant match; `LEASE_NOT_FOUND` → 404
- `createExpense`: property/unit/org scoped insert; `EXPENSE_SCOPE_NOT_FOUND` → 404
- data-access tests: `finance-create-scope.repository.test.ts`

---

## NHO-41 — Maintenance photos

### Decision
**Remediate** to private + signed access.

### Implementation
- Mobile stores object paths; GET/SSR rewrite to signed URLs
- Operator POST also rewrites `photoUrls`
- `parsePhotoUrls` accepts `https://` **or** object paths
- Migration prepared (not applied): `0068`

---

## NHO-55 — API auth / RBAC / webhooks

Unchanged from Phase 1 code land: empty-function PM fail-closed; units `MANAGE_PROPERTIES`; WhatsApp POST HMAC via `WHATSAPP_APP_SECRET`. Rate limiting + MFA Outside.

---

## Migrations review

| File | Purpose | Compatibility | Rollback |
|---|---|---|---|
| `0069_public_media_bucket.sql` | Create public `public-media` | Required before relying on new marketing uploads | Delete unused bucket/objects |
| `0067_documents_bucket_private_signed_access.sql` | `documents` private; drop public read; org-prefix writes | Deploy app first; legacy URLs still extractable | Set `public=true` (+ restore public select if needed) |
| `0068_maintenance_photos_private_signed_access.sql` | `maintenance-photos` private; tenant folder SELECT | Path + signed rewrite must be live | Set `public=true` + restore public SELECT policy |

**Apply order:** `0069` → `0067` → `0068`.

---

## Deploy / env / verify sequence

Canonical runbook: `runbooks/phase1-storage-deploy-sequence.md`.

Critical env: **`WHATSAPP_APP_SECRET`** (Meta app secret), plus existing `SUPABASE_SERVICE_ROLE_KEY` / `NEXT_PUBLIC_SUPABASE_URL` for signing.

---

## Verification (2026-12-13)

```text
pnpm -C apps/web-manager typecheck
# → clean (document-communication-context.test.ts fixtures fixed)

pnpm -C packages/data-access test
# → 13 passed (includes finance-create-scope)

pnpm -C apps/web-manager exec vitest run \
  src/lib/storage/documents-storage.test.ts \
  src/api/documents/document-file.test.ts \
  src/api/organizations/permissions.test.ts \
  src/api/security/org-idor.test.ts \
  src/api/maintenance/maintenance-request.test.ts \
  src/lib/notifications/document-communication-context.test.ts \
  src/app/api/webhooks/whatsapp/route.test.ts \
  # + P0 [id] route IDOR suites
# → focused suites green (75 cases in broader Phase 1 security run; maintenance + fixtures rechecked)
```

---

## Outstanding blockers before claiming Storage “private”

1. Marc approval to **deploy** Phase 1 app build.
2. Marc approval to set **`WHATSAPP_APP_SECRET`** in Vercel.
3. Marc approval to apply **`0069` → `0067` → `0068`**.
4. Post-migration smoke checklist in the runbook.
5. NHO-2 dashboard PITR retention + clone drill (unchanged Partial).

**Stop:** do not begin Phase 2 without Marc approval.
