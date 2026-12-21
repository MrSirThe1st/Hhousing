-- Restrict tenant JWT reads of organization operational tables.
-- Server-side access continues to bypass RLS via the postgres role.
-- Applied before 0090, so landlord / property_manager remain valid until the
-- unified operator rewrite. 0090 then limits this helper to operator only.
-- DO NOT APPLY without explicit approval.

create or replace function public.user_org_ids()
returns setof text as $$
  select membership.organization_id
  from public.organization_memberships membership
  join public.organizations organization
    on organization.id = membership.organization_id
  where membership.user_id = auth.uid()::text
    and membership.status = 'active'
    and membership.role in ('operator', 'landlord', 'property_manager')
    and organization.status = 'active'
$$ language sql stable security definer set search_path = public;
