# Role test accounts (Haraka + Orbit)

**Source of truth (machine-readable):** [role-test-accounts.json](./role-test-accounts.json)  
**Sync script:** `node apps/web-manager/scripts/sync-role-test-accounts.mjs`  
**Constraints:** Seed / Marc `+alias` accounts only. Never use genuine customer emails. No Orbit portfolio orgs in this pass.

## Password

| Domain | Password |
|---|---|
| `*@seed.demo` | `DemoSeed123!` |
| Marc Gmail aliases (`+admin`, `+orbit-*`, `+haraka-isolation`) | The password already set on those accounts |

## Login URLs

| Surface | URL |
|---|---|
| Haraka production | https://www.harakaproperty.com/login |
| Haraka local | http://localhost:3010/login |
| Orbit synthetic local | http://orbit.localhost:3010/login (requires hosts file + brand_hosts) |
| Owner portal | Same login; middleware routes active portal users to `/owner-portal` |
| Platform admin | Same login → `/admin` |
| Reseller admin | Orbit host login → `/reseller` |

## Maintenance bypass

- Table: `maintenance_bypass_users` (migration `0083`)
- Middleware skips the maintenance gate for `platform_admins` **or** allowlisted users
- **Does not** grant platform_admin, change RBAC, or weaken brand / org / reseller isolation
- Platform admins are intentionally **not** stored on the allowlist (they already bypass)

After enabling global or brand maintenance in `/admin/maintenance`, allowlisted role accounts can still reach their normal surfaces.

## Account matrix (3 per role)

### platform_admin → `/admin`

| Email | Org | Expected |
|---|---|---|
| `marcilungambuyu+admin@gmail.com` | — | SaaS admin, maintenance toggles |
| `admin@seed.demo` | — | SaaS admin, maintenance toggles |
| `admin2@seed.demo` | — | SaaS admin, maintenance toggles |

### landlord → `/dashboard` (Haraka)

| Email | Organization | Expected |
|---|---|---|
| `landlord1@seed.demo` | Seed Gestion Immobilière Kinshasa (`seed_org_01`) | Full operator CRUD; `canOwnProperties`; ADMIN function |
| `landlord2@seed.demo` | Seed Habitat Lubumbashi SARL (`seed_org_02`) | Full operator CRUD; `canOwnProperties` |
| `landlord3@seed.demo` | Seed Residences Kolwezi (`seed_org_03`) | Full operator CRUD; `canOwnProperties` |

### property_manager → `/dashboard` (Haraka)

| Email | Organization | Expected |
|---|---|---|
| `pm1@seed.demo` | `seed_org_01` | Full operator CRUD; ADMIN function |
| `pm2@seed.demo` | `seed_org_02` | Full operator CRUD; ADMIN function |
| `marcilungambuyu+haraka-isolation@gmail.com` | `seed_org_01` | Org-scoped only |

### org staff (team functions)

Same three as landlord1 / pm1 / pm2 (ADMIN function assigned). Use for staff-permission checks.

### managed-property owner → `/owner-portal`

| Email | Organization | Expected |
|---|---|---|
| `owner1@seed.demo` | `seed_org_01` | Portal for linked owner only |
| `owner2@seed.demo` | `seed_org_02` | Portal for linked owner only |
| `owner3@seed.demo` | `seed_org_03` (`seed_own_0015`) | Portal for linked owner only |

### tenant → mobile-tenant

| Email | Organization | Expected |
|---|---|---|
| `tenant1@seed.demo` | `seed_org_01` | Own lease / payments / maintenance; **no** web-manager |
| `tenant2@seed.demo` | `seed_org_01` | Same |
| `tenant3@seed.demo` | `seed_org_01` | Same |

### reseller_admin → `/reseller` (Orbit brand host)

| Email | Reseller | Expected |
|---|---|---|
| `marcilungambuyu+orbit-reseller@gmail.com` | Nhood Synthetic | Reseller + dual-hat operator (`org_nhood_operating_synthetic` after 0084) |
| `marcilungambuyu+orbit-sibling@gmail.com` | Orbit Sibling Synthetic | Cross-reseller isolation; no Nhood operating membership |
| `reseller3@seed.demo` | Nhood Synthetic | Reseller + dual-hat operator (`org_nhood_operating_synthetic` after 0084) |

**Note:** After Phase 4B (`0084`), Nhood reseller admins get explicit membership on the synthetic operating org for workspace switching. Sibling reseller does not.

## Isolation rules while testing

1. Seed orgs only — do not operate inside genuine customer orgs.
2. Bypass ≠ privilege: a bypassed landlord still cannot open `/admin` or another org’s data.
3. Reseller admins must use an Orbit allowlisted host (`orbit-demo.harakaproperty.com` in prod, `orbit.localhost` locally).
4. Re-sync after adding emails: edit `role-test-accounts.json`, then run `sync-role-test-accounts.mjs`.
