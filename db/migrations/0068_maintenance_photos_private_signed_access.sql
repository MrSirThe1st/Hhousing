-- NHO-41: Remediate maintenance-photos to private + auth download (align with Core NHO-40).
-- DO NOT APPLY without explicit Marc approval.
--
-- Decision (Phase 1): Do **not** accept permanent public CDN for maintenance photos in Core.
-- Remediate to private bucket; tenant/operator UIs must use signed or authenticated download.
--
-- Preconditions:
-- 1. Mobile upload stores object paths; GET APIs rewrite photoUrls via signed URLs.
-- 2. parsePhotoUrls accepts object paths (not only https://).
--
-- Existing photo_urls that store public CDN URLs remain valid: extractStorageObjectPath + sign.
--
-- Rollback (re-publicize):
--   update storage.buckets set public = true where id = 'maintenance-photos';
--   create policy "Public read access for maintenance photos"
--   on storage.objects for select using (bucket_id = 'maintenance-photos');

update storage.buckets
set public = false
where id = 'maintenance-photos';

drop policy if exists "Public read access for maintenance photos" on storage.objects;

-- Keep tenant-owned write policies from 0045; authenticated read for own folder only.
drop policy if exists "Tenants can read their maintenance photos" on storage.objects;
create policy "Tenants can read their maintenance photos"
on storage.objects for select
to authenticated
using (
  bucket_id = 'maintenance-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- Operator/service downloads for Core use service-role signed URLs (app layer),
-- not a public SELECT policy.
