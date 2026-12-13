-- NHO-40 follow-up: dedicated public bucket for intentional marketing/brand media.
-- DO NOT APPLY without explicit Marc approval.
--
-- Separates public logos / property & listing photos / avatars from the private
-- `documents` bucket (leases, IDs, receipts). App uploads for public categories
-- must target this bucket before or with migration 0067.
--
-- Rollback:
--   -- move objects out first if needed, then:
--   delete from storage.objects where bucket_id = 'public-media';
--   delete from storage.buckets where id = 'public-media';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'public-media',
  'public-media',
  true,
  10485760, -- 10 MB
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml', 'image/heic']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "public_media_authenticated_insert" on storage.objects;
drop policy if exists "public_media_authenticated_update" on storage.objects;
drop policy if exists "public_media_authenticated_delete" on storage.objects;
drop policy if exists "public_media_public_select" on storage.objects;

create policy "public_media_authenticated_insert"
on storage.objects for insert
to authenticated
with check (bucket_id = 'public-media');

create policy "public_media_authenticated_update"
on storage.objects for update
to authenticated
using (bucket_id = 'public-media')
with check (bucket_id = 'public-media');

create policy "public_media_authenticated_delete"
on storage.objects for delete
to authenticated
using (bucket_id = 'public-media');

-- Public CDN read (intentional).
create policy "public_media_public_select"
on storage.objects for select
using (bucket_id = 'public-media');
