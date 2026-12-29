-- Restore tenant maintenance-photo uploads after operator-only user_org_ids().
-- Apply only with explicit approval.
--
-- 0087 allowed {organizationId}/maintenance/{userId}/... through public.user_org_ids().
-- 0089 and 0090 limited that helper to active operators so tenant JWTs cannot read
-- operational tables. Tenants then fail the organization-prefix INSERT policy, while
-- the 0045/0068 {auth.uid()}/... policies do not match the current mobile path.
--
-- This migration:
--   * adds a tenant-only helper and storage policies for the organization prefix
--   * blocks suspended users from maintenance-photo storage access
--   * recreates operator organization-prefix policies with the same suspension check
--   * drops the legacy {auth.uid()}/... policies, which bypass organization, ownership
--     and suspension checks. Production currently has no maintenance-photo objects
--     and the API already rejects user-prefix paths.
--
-- user_org_ids() stays operator-only. The bucket stays private. Signed URL reads
-- stay on the service role.
--
-- Compatibility: current mobile and operator uploads already use the organization
-- prefix. No backfill.
--
-- Rollback:
--   drop policy if exists "maintenance_photos_insert_tenant_org_prefix" on storage.objects;
--   drop policy if exists "maintenance_photos_select_tenant_org_prefix" on storage.objects;
--   drop policy if exists "maintenance_photos_update_tenant_org_prefix" on storage.objects;
--   drop policy if exists "maintenance_photos_delete_tenant_org_prefix" on storage.objects;
--   drop function if exists public.user_tenant_org_ids();
--   drop function if exists public.user_is_suspended();
--   Recreate 0045/0068 legacy policies and 0087 operator policies from those files.

create or replace function public.user_is_suspended()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.platform_user_statuses
    where user_id = auth.uid()
      and status = 'suspended'
  )
$$;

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

-- Legacy user-prefix policies allow any authenticated JWT, including a suspended
-- account, to write {auth.uid()}/... without organization or ownership checks.
drop policy if exists "Tenants can upload maintenance photos" on storage.objects;
drop policy if exists "Tenants can update their maintenance photos" on storage.objects;
drop policy if exists "Tenants can delete their maintenance photos" on storage.objects;
drop policy if exists "Tenants can read their maintenance photos" on storage.objects;

drop policy if exists "maintenance_photos_insert_org_prefix" on storage.objects;
create policy "maintenance_photos_insert_org_prefix"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'maintenance-photos'
  and not public.user_is_suspended()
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
  and not public.user_is_suspended()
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
  and not public.user_is_suspended()
  and (storage.foldername(name))[1] in (select public.user_org_ids())
  and (storage.foldername(name))[2] = 'maintenance'
  and (storage.foldername(name))[3] = auth.uid()::text
)
with check (
  bucket_id = 'maintenance-photos'
  and not public.user_is_suspended()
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
  and not public.user_is_suspended()
  and (storage.foldername(name))[1] in (select public.user_org_ids())
  and (storage.foldername(name))[2] = 'maintenance'
  and (storage.foldername(name))[3] = auth.uid()::text
);

drop policy if exists "maintenance_photos_insert_tenant_org_prefix" on storage.objects;
create policy "maintenance_photos_insert_tenant_org_prefix"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'maintenance-photos'
  and not public.user_is_suspended()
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
  and not public.user_is_suspended()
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
  and not public.user_is_suspended()
  and (storage.foldername(name))[1] in (select public.user_tenant_org_ids())
  and (storage.foldername(name))[2] = 'maintenance'
  and (storage.foldername(name))[3] = auth.uid()::text
)
with check (
  bucket_id = 'maintenance-photos'
  and not public.user_is_suspended()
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
  and not public.user_is_suspended()
  and (storage.foldername(name))[1] in (select public.user_tenant_org_ids())
  and (storage.foldername(name))[2] = 'maintenance'
  and (storage.foldername(name))[3] = auth.uid()::text
);
