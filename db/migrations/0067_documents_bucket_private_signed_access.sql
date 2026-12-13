-- NHO-40: Make Core `documents` Storage bucket private and require authorized access.
-- DO NOT APPLY without explicit Marc approval (Phase 1 gate).
--
-- Preconditions (ordered):
-- 1. Deploy app with auth download routes + public-media uploads for logos/listings.
-- 2. Apply 0069_public_media_bucket.sql (or create public-media equivalently) first.
-- 3. Ops smoke: sensitive docs open via /api/documents/{id}/file; logos served from public-media
--    or signed resolveDisplayMediaUrl for legacy documents paths.
--
-- Existing `documents.file_url` public URLs remain valid inputs: the app extracts the object
-- path and creates short-lived signed URLs via the service role.
--
-- Rollback (re-publicize — only if needed; restores anonymous CDN read):
--   update storage.buckets set public = true where id = 'documents';
--   -- restore prior broad authenticated policies from historical migrations if required

update storage.buckets
set public = false
where id = 'documents';

-- Replace broad authenticated write policies with org-folder scoped policies.
drop policy if exists "documents_authenticated_insert" on storage.objects;
drop policy if exists "documents_authenticated_update" on storage.objects;
drop policy if exists "documents_authenticated_select" on storage.objects;
drop policy if exists "documents_authenticated_delete" on storage.objects;
drop policy if exists "documents_authenticated_insert_org_prefix" on storage.objects;
drop policy if exists "documents_authenticated_update_org_prefix" on storage.objects;
drop policy if exists "documents_authenticated_delete_org_prefix" on storage.objects;

-- Authenticated users may only mutate objects under a non-empty first folder segment
-- (org id or users/). App downloads use service-role signed URLs.
create policy "documents_authenticated_insert_org_prefix"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'documents'
  and (storage.foldername(name))[1] is not null
);

create policy "documents_authenticated_update_org_prefix"
on storage.objects for update
to authenticated
using (
  bucket_id = 'documents'
  and (storage.foldername(name))[1] is not null
)
with check (
  bucket_id = 'documents'
  and (storage.foldername(name))[1] is not null
);

create policy "documents_authenticated_delete_org_prefix"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'documents'
  and (storage.foldername(name))[1] is not null
);

-- No public SELECT policy: anonymous CDN reads must fail after this migration.
