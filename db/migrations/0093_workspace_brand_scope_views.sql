-- Brand-scoped workspace listing for JWT clients used by middleware and desktop auth.
-- Reseller and brand tables remain deny-all for authenticated reads; these views
-- expose only the caller's own assignment scope.
-- DO NOT APPLY without explicit approval.

create or replace view public.public_reseller_admin_workspaces
with (security_invoker = false) as
select
  admin.user_id,
  admin.reseller_id,
  reseller.brand_id,
  reseller.status as reseller_status,
  brand.status as brand_status
from public.reseller_admins admin
join public.resellers reseller on reseller.id = admin.reseller_id
join public.brands brand on brand.id = reseller.brand_id
where admin.user_id = auth.uid()
  and admin.status = 'active'
  and reseller.status = 'active'
  and brand.status = 'active';

grant select on public.public_reseller_admin_workspaces to authenticated;

create or replace view public.public_owner_portal_workspaces
with (security_invoker = false) as
select
  access.user_id,
  access.organization_id,
  coalesce(nullif(organization.brand_id, ''), 'brand_haraka') as brand_id,
  organization.status as organization_status
from public.owner_portal_accesses access
join public.organizations organization on organization.id = access.organization_id
where access.user_id = auth.uid()
  and access.status = 'active'
  and organization.status = 'active';

grant select on public.public_owner_portal_workspaces to authenticated;
