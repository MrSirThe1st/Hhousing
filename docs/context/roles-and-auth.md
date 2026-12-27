# Roles and Auth

## Core roles

| Role | Where | Access | Notes |
|---|---|---|---|
| **tenant** | Mobile app only | Own lease, payments, requests, messages, documents | Created when a user is linked to a lease. Never granted web-manager access. |
| **operator** | web-manager | Organization operations according to principal status and assigned team functions | Replaces the obsolete `landlord` and `property_manager` membership roles. |
| **platform_admin** | web-manager `/admin` | Cross-organization SaaS ops | Stored in `platform_admins`. Independent of organization membership. |
| **reseller_admin** | web-manager `/reseller` | Partner commercial console | Stored in `reseller_admins`. Independent of organization membership. Distinct from organization team functions. |

Property Owner portal access is not a membership role. It is granted through `owners` and `owner_portal_accesses`.

## Organization principal

Each organization persists `principal_user_id`. The principal must be an active operator member of that organization. Runtime authorization must not infer ownership from membership `created_at`.

- Organization Owner: the principal.
- Team Member: any other operator, with access determined by assigned functions.
- Empty team functions grant full write only to the principal.

Principal transfer is an explicit operation. The principal membership cannot be removed or inactivated.

## Official organizations

- `org_kind`: `customer` | `platform_operating` | `reseller_operating`.
- Exactly one Haraka official operating organization.
- Exactly one official operating organization per reseller. The existing Nhood operating organization is reused.
- Designated principal Super Administrator owns the Haraka official organization.
- Designated principal reseller administrator owns that reseller’s official organization.
- Other administrators do not automatically receive operational memberships.
- Official organizations use the same operational and financial architecture as customer organizations.

## Membership model

```sql
organization_memberships (
  id text primary key,
  user_id text not null,
  organization_id text not null,
  role text not null check (role in ('tenant', 'operator')),
  can_own_properties boolean not null default false,
  status text not null default 'active' check (status in ('invited', 'active', 'inactive')),
  created_at timestamptz not null default now()
)
```

## Authorization rules

- Operators and tenants: `organization_memberships`.
- Platform admins: `platform_admins`.
- Reseller admins: `reseller_admins`. The designated reseller principal always has the full commercial permission set. Other reseller administrators receive default-deny grants for commercial management, customer administration, packages, reporting, settings and administrator management. Existing non-principal administrators keep commercial, customer, package and reporting access; settings and administrator management require an explicit grant. These grants never confer `platform_admin` privileges or customer operational records.
- Suspended users cannot obtain a session.
- Suspended organizations cannot be used by operators.
- Tenants are rejected from web-manager.
- Auth account deletion is refused while the user is principal of any organization or still holds a platform or reseller administrator assignment. Auth is also kept while tenant memberships or owner-portal access remain. Principal transfer and administrator revocation must complete through their authorized workflows first.
- Workspace cookies are selection hints, never proof of authorization.
- Every protected request independently validates the relevant assignment and scope.
- Users with two or more authorized workspaces choose a workspace after login.
- Users with exactly one authorized workspace are redirected to it.
- Multi-organization operators keep the organization selector.

## Team functions

Assignable functions: Property Manager (`LEASING_AGENT` in code), Administrator, Accountant, Leasing Agent, Maintenance Manager. Only the principal or a member with organization-admin authority can assign `ADMIN`.

## Verification

Platform administrators may mark an organization verified. Verification never grants permissions, entitlements or administrative authority. Customers and reseller administrators cannot assign verification.
