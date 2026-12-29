-- Restore tenant maintenance-photo uploads after operator-only user_org_ids().
-- Prepared only. Do not apply until approved.
--
-- 0087 allowed {organizationId}/maintenance/{userId}/... through public.user_org_ids().
-- 0089 and 0090 limited that helper to active operators so tenant JWTs cannot read
-- operational tables. Tenants then fail the organization-prefix INSERT policy, while
-- the 0045/0068 {auth.uid()}/... policies do not match the current mobile path.
--
-- This migration adds a tenant-only helper and storage policies. It does not restore
-- tenants to user_org_ids(), does not change operator policies, and keeps the bucket
-- private. Signed URL reads stay on the service role.
--
-- Compatibility: existing operator uploads and legacy user-prefix objects are unchanged.
-- No backfill. Production currently has no maintenance-photo objects.
--
-- Rollback:
--   drop policy if exists "maintenance_photos_insert_tenant_org_prefix" on storage.objects;
--   drop policy if exists "maintenance_photos_select_tenant_org_prefix" on storage.objects;
--   drop policy if exists "maintenance_photos_update_tenant_org_prefix" on storage.objects;
--   drop policy if exists "maintenance_photos_delete_tenant_org_prefix" on storage.objects;
--   drop function if exists public.user_tenant_org_ids();

create or replace function public.user_tenant_org_ids()
returns setof text
language sql
stable
security definer
set search_path = public
as $$
  select membership.organization_id
  from public.organization_memberships membership
  join public.organizations organization
    on organization.id = membership.organization_id
  where membership.user_id = auth.uid()::text
    and membership.status = 'active'
    and membership.role = 'tenant'
    and organization.status = 'active'
$$;

drop policy if exists "maintenance_photos_insert_tenant_org_prefix" on storage.objects;
create policy "maintenance_photos_insert_tenant_org_prefix"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'maintenance-photos'
  and (storage.foldername(name))[1] in (select public.user_tenant_org_ids())
  and (storage.foldername(name))[2] = 'maintenance'
  and (storage.foldername(name))[3] = auth.uid()::text
);

drop policy if exists "maintenance_photos_select_tenant_org_prefix" on storage.objects;
create policy "maintenance_photos_select_tenant_org_prefix"
on storage.objects for select
to authenticated
using (
  bucket_id = 'maintenance-photos'
  and (storage.foldername(name))[1] in (select public.user_tenant_org_ids())
  and (storage.foldername(name))[2] = 'maintenance'
  and (storage.foldername(name))[3] = auth.uid()::text
);

drop policy if exists "maintenance_photos_update_tenant_org_prefix" on storage.objects;
create policy "maintenance_photos_update_tenant_org_prefix"
on storage.objects for update
to authenticated
using (
  bucket_id = 'maintenance-photos'
  and (storage.foldername(name))[1] in (select public.user_tenant_org_ids())
  and (storage.foldername(name))[2] = 'maintenance'
  and (storage.foldername(name))[3] = auth.uid()::text
)
with check (
  bucket_id = 'maintenance-photos'
  and (storage.foldername(name))[1] in (select public.user_tenant_org_ids())
  and (storage.foldername(name))[2] = 'maintenance'
  and (storage.foldername(name))[3] = auth.uid()::text
);

drop policy if exists "maintenance_photos_delete_tenant_org_prefix" on storage.objects;
create policy "maintenance_photos_delete_tenant_org_prefix"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'maintenance-photos'
  and (storage.foldername(name))[1] in (select public.user_tenant_org_ids())
  and (storage.foldername(name))[2] = 'maintenance'
  and (storage.foldername(name))[3] = auth.uid()::text
);
