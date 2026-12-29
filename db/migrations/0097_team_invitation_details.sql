-- Existing invitations remain email-only. Existing members retain identity fallbacks.
alter table public.team_member_invitations
  add column full_name text,
  add column phone text,
  add column function_codes text[] not null default '{}',
  add constraint team_invitation_details_complete check (
    (full_name is null and phone is null and cardinality(function_codes) = 0)
    or (full_name is not null and length(btrim(full_name)) between 1 and 120
        and phone is not null and phone ~ '^[+]?[0-9]{7,15}$'
        and cardinality(function_codes) > 0)
  );

-- A user can have different contact details in different organizations.
alter table public.organization_memberships
  add column team_full_name text,
  add column team_phone text;
