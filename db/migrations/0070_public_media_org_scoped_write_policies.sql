-- NHO-40 follow-up: harden public-media write policies to org / own-avatar scope.
-- DO NOT APPLY without explicit Marc approval.
--
-- Finding (2026-12-14):
--   Anonymous SELECT via public CDN is intentional and correct.
--   Anonymous INSERT/UPDATE/DELETE are already denied (authenticated-only policies).
--   Authenticated INSERT/UPDATE/DELETE were bucket-wide with no org prefix — any signed-in
--   user could overwrite/delete another org's logos, listing images, or portraits.
--
-- Path conventions (app uploads):
--   {organizationId}/branding|property-photos|listing-media|owner-photos|tenant-photos/...
--   users/{auth.uid()}/avatar/...
--
-- Rollback:
--   Recreate the permissive authenticated write policies from 0069 (bucket_id only).

drop policy if exists "public_media_authenticated_insert" on storage.objects;
drop policy if exists "public_media_authenticated_update" on storage.objects;
drop policy if exists "public_media_authenticated_delete" on storage.objects;
drop policy if exists "public_media_authenticated_insert_org_or_self" on storage.objects;
drop policy if exists "public_media_authenticated_update_org_or_self" on storage.objects;
drop policy if exists "public_media_authenticated_delete_org_or_self" on storage.objects;

-- Keep intentional public CDN read (do not drop public_media_public_select).

create policy "public_media_authenticated_insert_org_or_self"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'public-media'
  and (
    (
      (storage.foldername(name))[1] in (select public.user_org_ids())
      and (storage.foldername(name))[2] in (
        'branding',
        'property-photos',
        'listing-media',
        'owner-photos',
        'tenant-photos'
      )
    )
    or (
      (storage.foldername(name))[1] = 'users'
      and (storage.foldername(name))[2] = auth.uid()::text
    )
  )
);

create policy "public_media_authenticated_update_org_or_self"
on storage.objects for update
to authenticated
using (
  bucket_id = 'public-media'
  and (
    (
      (storage.foldername(name))[1] in (select public.user_org_ids())
      and (storage.foldername(name))[2] in (
        'branding',
        'property-photos',
        'listing-media',
        'owner-photos',
        'tenant-photos'
      )
    )
    or (
      (storage.foldername(name))[1] = 'users'
      and (storage.foldername(name))[2] = auth.uid()::text
    )
  )
)
with check (
  bucket_id = 'public-media'
  and (
    (
      (storage.foldername(name))[1] in (select public.user_org_ids())
      and (storage.foldername(name))[2] in (
        'branding',
        'property-photos',
        'listing-media',
        'owner-photos',
        'tenant-photos'
      )
    )
    or (
      (storage.foldername(name))[1] = 'users'
      and (storage.foldername(name))[2] = auth.uid()::text
    )
  )
);

create policy "public_media_authenticated_delete_org_or_self"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'public-media'
  and (
    (
      (storage.foldername(name))[1] in (select public.user_org_ids())
      and (storage.foldername(name))[2] in (
        'branding',
        'property-photos',
        'listing-media',
        'owner-photos',
        'tenant-photos'
      )
    )
    or (
      (storage.foldername(name))[1] = 'users'
      and (storage.foldername(name))[2] = auth.uid()::text
    )
  )
);
