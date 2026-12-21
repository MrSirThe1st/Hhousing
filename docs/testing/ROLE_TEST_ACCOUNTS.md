# Role test accounts (Haraka + Orbit UAT)

**Source of truth (machine-readable):** [role-test-accounts.json](./role-test-accounts.json)  
**UAT guide:** [UAT_ACCEPTANCE_RESET.md](./UAT_ACCEPTANCE_RESET.md)  
**Constraints:** Seed / Marc `+alias` accounts only. Never use genuine customer emails.

## Password

| Domain | Password |
|---|---|
| `*@seed.demo` | `DemoSeed123!` unless rotated |
| Marc Gmail aliases (`+admin`, `+orbit-*`, `+haraka-isolation`) | The password already set on those accounts |

## Login URLs

| Surface | URL |
|---|---|
| Haraka production | https://www.harakaproperty.com/login |
| Haraka local | http://localhost:3010/login |
| Orbit production | https://orbit-demo.harakaproperty.com/login |
| Orbit synthetic local | http://orbit.localhost:3010/login (requires hosts file + brand_hosts) |
| Owner portal | Same login; middleware routes active portal users to `/owner-portal` |
| Platform admin | Same login → `/admin` when that is the only workspace |
| Multi-workspace principal | Same login → `/select-workspace` when two or more workspaces are authorized |
| Reseller admin | Orbit host login → `/reseller` when that is the only workspace |

## Maintenance bypass

- Table: `maintenance_bypass_users` (migration `0083`)
- Middleware skips the maintenance gate for `platform_admins` **or** allowlisted users
- **Does not** grant platform_admin, change RBAC, or weaken brand / org / reseller isolation
- Platform admins are intentionally **not** stored on the allowlist (they already bypass)

Global maintenance is on. Allowlisted role accounts can still reach their normal surfaces.

## Account matrix

### platform_admin

| Email | Org | Expected |
|---|---|---|
| `marcilungambuyu+admin@gmail.com` | — | SaaS admin, maintenance toggles |
| `admin@seed.demo` | `org_haraka_operating` after designation | Designated Haraka principal; picker for platform admin and Haraka Property |
| `admin2@seed.demo` | — | Ordinary platform admin; no automatic operational membership |

### organization principal / operator → `/dashboard` (Haraka)

| Email | Organization | Expected |
|---|---|---|
| `landlord1@seed.demo` | Haraka Gestion Kinshasa (`uat_org_haraka_gestion`) | Organization principal; Horizon CRUD; ADMIN function |
| `landlord2@seed.demo` | Villa Les Acacias (`uat_org_haraka_acacias`) | Independent principal managing own property |

### team operators → `/dashboard`

| Email | Organization | Expected |
|---|---|---|
| `pm1@seed.demo` | `uat_org_haraka_gestion` | Horizon operator; ADMIN function |
| `uat.accountant@seed.demo` | `uat_org_haraka_gestion` | ACCOUNTANT: payments, invoices, reports |
| `uat.leasing@seed.demo` | `uat_org_haraka_gestion` | LEASING_AGENT: leases and tenants; invoices denied without `view_payments` |
| `marcilungambuyu+haraka-isolation@gmail.com` | `uat_org_haraka_gestion` | Haraka org scope only |
| `uat.palmier.pm@seed.demo` | Orbit Client Palmier (`uat_org_orbit_palmier`) | Palmier only; Orbit host |

The designated Nhood reseller principal uses the Orbit host picker, then can switch into the official operating workspace for Émeraude and Bellevue. Ordinary reseller admins have no automatic operating membership.

### managed-property owner → `/owner-portal`

| Email | Scope |
|---|---|
| `owner1@seed.demo` | Résidence Horizon only |
| `owner2@seed.demo` | Villa Les Acacias only |
| `uat.owner.palmier@seed.demo` | Résidence Palmier only |
| `uat.owner.nhood@seed.demo` | Émeraude and Bellevue only |

### tenant → mobile-tenant

| Email | Lease |
|---|---|
| `tenant1@seed.demo` | Horizon A1, December rent paid |
| `tenant2@seed.demo` | Horizon RDC-02, December unpaid |
| `tenant3@seed.demo` | Villa Les Acacias, December unpaid |
| `uat.tenant.palmier@seed.demo` | Palmier P2, partial October invoice |

Tenants are denied manager APIs. A tenant web `/dashboard` visit currently redirects to `/account-type`.

### reseller_admin → `/reseller` (Orbit brand host)

| Email | Reseller | Expected |
|---|---|---|
| `marcilungambuyu+orbit-reseller@gmail.com` | Nhood Synthetic | Designated reseller principal; picker for reseller admin and official operating workspace |
| `marcilungambuyu+orbit-sibling@gmail.com` | Orbit Sibling Synthetic | Cross-reseller isolation; no Nhood customer portfolio |
| `reseller3@seed.demo` | Nhood Synthetic | Ordinary reseller admin; no automatic operational membership |

## Isolation rules while testing

1. Use only the UAT organizations above.
2. Bypass ≠ privilege: a bypassed operator still cannot open `/admin` or another org’s data.
3. Reseller admins must use an Orbit allowlisted host.
4. Detached leftover seed accounts (`landlord3`, `pm2`, `owner3`, `tenant4`–`tenant8`) have no organization membership.
