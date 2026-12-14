-- Phase 4 security: tighten documents Storage authenticated writes to membership org scope.
-- DO NOT APPLY without explicit Marc approval.
--
-- Finding (NHO-40 follow-up / Phase 4):
--   Migration 0067 scoped writes to "non-null first folder segment" only.
--   Any authenticated JWT could INSERT/UPDATE/DELETE under another org's prefix via Storage API.
--   Downloads remain BFF + service-role signed URLs; this closes the direct Storage write bypass.
--
-- Path convention: {organizationId}/... under bucket `documents`.
-- Also allow users/{auth.uid()}/... if used for private user-scoped docs (defensive).
--
-- Rollback:
--   Recreate 0067 policies (non-null first segment only) — not recommended.

drop policy if exists "documents_authenticated_insert_org_prefix" on storage.objects;
drop policy if exists "documents_authenticated_update_org_prefix" on storage.objects;
drop policy if exists "documents_authenticated_delete_org_prefix" on storage.objects;
drop policy if exists "documents_authenticated_insert_org_membership" on storage.objects;
drop policy if exists "documents_authenticated_update_org_membership" on storage.objects;
drop policy if exists "documents_authenticated_delete_org_membership" on storage.objects;

create policy "documents_authenticated_insert_org_membership"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'documents'
  and (
    (storage.foldername(name))[1] in (select public.user_org_ids())
    or (
      (storage.foldername(name))[1] = 'users'
      and (storage.foldername(name))[2] = auth.uid()::text
    )
  )
);

create policy "documents_authenticated_update_org_membership"
on storage.objects for update
to authenticated
using (
  bucket_id = 'documents'
  and (
    (storage.foldername(name))[1] in (select public.user_org_ids())
    or (
      (storage.foldername(name))[1] = 'users'
      and (storage.foldername(name))[2] = auth.uid()::text
    )
  )
)
with check (
  bucket_id = 'documents'
  and (
    (storage.foldername(name))[1] in (select public.user_org_ids())
    or (
      (storage.foldername(name))[1] = 'users'
      and (storage.foldername(name))[2] = auth.uid()::text
    )
  )
);

create policy "documents_authenticated_delete_org_membership"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'documents'
  and (
    (storage.foldername(name))[1] in (select public.user_org_ids())
    or (
      (storage.foldername(name))[1] = 'users'
      and (storage.foldername(name))[2] = auth.uid()::text
    )
  )
);

-- Still no public SELECT on documents (bucket remains private).
