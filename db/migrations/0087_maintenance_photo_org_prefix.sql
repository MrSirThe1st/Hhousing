-- Phase 5 export isolation. Prepared only. Do not apply until approved.
--
-- Existing objects stay at {auth.uid()}/... and the 0045/0068 policies still allow
-- that prefix. New objects use {organizationId}/maintenance/{userId}/...
-- The first folder is an organization the user belongs to. A user id is not
-- treated as organization ownership.
--
-- The uploading member can read the object they wrote. 0068 still limits
-- authenticated SELECT to {auth.uid()}/..., which does not match this prefix.
-- Operator downloads stay on service-role signed URLs.
--
-- Rollback:
--   drop policy if exists "maintenance_photos_insert_org_prefix" on storage.objects;
--   drop policy if exists "maintenance_photos_select_org_prefix" on storage.objects;
--   drop policy if exists "maintenance_photos_update_org_prefix" on storage.objects;
--   drop policy if exists "maintenance_photos_delete_org_prefix" on storage.objects;

drop policy if exists "maintenance_photos_insert_org_prefix" on storage.objects;
create policy "maintenance_photos_insert_org_prefix"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'maintenance-photos'
  and (storage.foldername(name))[1] in (select public.user_org_ids())
  and (storage.foldername(name))[2] = 'maintenance'
  and (storage.foldername(name))[3] = auth.uid()::text
);

drop policy if exists "maintenance_photos_select_org_prefix" on storage.objects;
create policy "maintenance_photos_select_org_prefix"
on storage.objects for select
to authenticated
using (
  bucket_id = 'maintenance-photos'
  and (storage.foldername(name))[1] in (select public.user_org_ids())
  and (storage.foldername(name))[2] = 'maintenance'
  and (storage.foldername(name))[3] = auth.uid()::text
);

drop policy if exists "maintenance_photos_update_org_prefix" on storage.objects;
create policy "maintenance_photos_update_org_prefix"
on storage.objects for update
to authenticated
using (
  bucket_id = 'maintenance-photos'
  and (storage.foldername(name))[1] in (select public.user_org_ids())
  and (storage.foldername(name))[2] = 'maintenance'
  and (storage.foldername(name))[3] = auth.uid()::text
)
with check (
  bucket_id = 'maintenance-photos'
  and (storage.foldername(name))[1] in (select public.user_org_ids())
  and (storage.foldername(name))[2] = 'maintenance'
  and (storage.foldername(name))[3] = auth.uid()::text
);

drop policy if exists "maintenance_photos_delete_org_prefix" on storage.objects;
create policy "maintenance_photos_delete_org_prefix"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'maintenance-photos'
  and (storage.foldername(name))[1] in (select public.user_org_ids())
  and (storage.foldername(name))[2] = 'maintenance'
  and (storage.foldername(name))[3] = auth.uid()::text
);
