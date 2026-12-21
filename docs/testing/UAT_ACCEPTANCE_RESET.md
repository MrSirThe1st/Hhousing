# Haraka UAT acceptance reset

Status: **executed 2026-12-20**. Synthetic operational data was cleaned and replaced with the deterministic French UAT dataset. Global maintenance remains on. Phase 7 was not started.

This file records the historical reset that is currently hosted. After the approved `0089`–`0093` migration, the in-place UAT portfolio already used operator memberships and persisted principals, and the replacement seed refused to duplicate a reconciled dataset. Designated principals own the official operating organizations. Ordinary administrators have no automatic operating membership.

Re-run only with an explicit incomplete-dataset recovery. A successful second execute refuses to duplicate.

Target: Supabase project `limhbsmlftgiaqxpoxkf` (the workspace `DATABASE_URL`). The owner has confirmed there are no real customers and that current operational and financial rows are synthetic.

Clock for the new dataset: **2026-12-20**. Seed ids use the `uat_` prefix. Re-running the approved seed after a successful reset must reproduce the same ids, amounts, and statuses.

Do not use:

- `POST /api/profile/delete` or any account-deletion endpoint
- `pnpm seed:demo:wipe` / `wipeSeedData` (it deletes `@seed.demo` platform admins and only tagged `seed_*` orgs)
- `pnpm seed:demo` / `seed:demo:refresh` (non-deterministic faker seed)
- Phase 5 Orbit demonstration seed
- Maintenance-mode disable
- Phase 7

---

## 1. Records and accounts to preserve

### Platform and brand configuration

| Record | Current state | Action |
|---|---|---|
| Schema and applied migrations through `0088` | Intact | Keep |
| `brands` | `brand_haraka`, `brand_orbit_synthetic` | Keep |
| `brand_hosts` | 7 hosts, including `www.harakaproperty.com` and `orbit-demo.harakaproperty.com` | Keep |
| `resellers` | Nhood Synthetic (`both`), Orbit Sibling Synthetic (`invitation_only`) | Keep |
| `commercial_packages` | Core Pilot (Nhood default), Acceptance Mixed Modules, Isolation Baseline | Keep |
| `package_entitlements` | 24 rows | Keep |
| `finance_ledger_accounts` | 3 | Keep |
| `finance_ledger_categories` | 16 | Keep |
| `service_provider_categories` | 6 French catalogues | Keep |
| `platform_billing_settings` | 1 | Keep |
| `platform_runtime_settings` | `global_maintenance_enabled = true` | Keep **on** |
| `platform_audit_logs` | 6 | Keep |
| `email_templates` | 0 | Keep empty |

Brand `maintenance_enabled` is currently false on both brands. Global maintenance is the active gate. Do not change either flag.

### Privileged accounts

| Email | Role | Notes |
|---|---|---|
| `marcilungambuyu+admin@gmail.com` | platform_admin | Keep login; existing password |
| `admin@seed.demo` | platform_admin | Keep login; `DemoSeed123!` unless rotated |
| `admin2@seed.demo` | platform_admin | Keep login; `DemoSeed123!` unless rotated |
| `marcilungambuyu+orbit-reseller@gmail.com` | Nhood reseller_admin + dual-hat on `org_nhood_operating_synthetic` | Keep |
| `reseller3@seed.demo` | Nhood reseller_admin + dual-hat on operating org | Keep |
| `marcilungambuyu+orbit-sibling@gmail.com` | Sibling reseller_admin | Keep; no customer portfolio |

### Maintenance bypass

Keep the allowlist mechanism. After reseed, re-sync bypass rows to the UAT login matrix. Platform admins stay off the allowlist because they already bypass.

Current 15 bypass emails: `landlord1/2/3`, `pm1/2`, `owner1/2/3`, `tenant1/2/3`, `reseller3`, `+haraka-isolation`, `+orbit-reseller`, `+orbit-sibling`.

### Operating organization shell

Keep `org_nhood_operating_synthetic`:

- `org_kind = reseller_operating`
- brand Orbit, reseller Nhood
- subscription `sub_nhood_operating_synthetic` on `pkg_nhood_core_pilot`
- dual-hat memberships for the two Nhood reseller admins

Wipe operating-org **operational** rows if any appear later. Today it has 0 properties, 0 ledger rows.

### Auth users that are not platform or reseller admins

Preserve the auth user rows. Do not delete leftover Gmail / phone / example logins in this reset. After cleanup they will have **no organization membership** until a later, separately approved prune.

This includes the owner's mailbox `marcilungambuyu@gmail.com` and leftover personal test Gmail accounts currently attached to synthetic orgs.

---

## 2. Dry-run summary (read-only, 2026-12-20)

Maintenance: **global on**. Anonymous hosts should continue to rewrite to `/maintenance`.

### Current portfolio

| Count | Value |
|---|---|
| Organizations | 19 (15 Haraka direct, 3 Orbit smoke customers, 1 Nhood operating) |
| Properties / units | 36 / 153 |
| Leases / tenants | 119 / 126 |
| Payments | 900 (587 overdue, 308 paid, 5 cancelled) |
| Ledger entries | 1,160 |
| Invoices | 12 (9 paid, 1 issued, 2 void) |
| Expenses | 58 |
| Documents rows | 52 |
| Storage objects | 89 (`documents` 82, `listing-media` 4, `maintenance-photos` 1, `public-media` 2) |
| Auth users | 48 (19 `@seed.demo`, 27 Gmail, 2 other) |
| Memberships | 49 |
| Owners / owner-portal accesses | 21 / 3 |
| Exchange rates | 2, both on `seed_org_01`, USD/CDF 2250 |
| SaaS invoices | 16 issued |
| Reseller invitations | 5 (2 accepted, 2 revoked, 1 pending) |
| Provisioning requests | 1 requested, named `Résidence Horizon`, no organization yet |

Posted ledger totals today (will be removed with operational cleanup):

| Currency | Direction | Rows | Amount |
|---|---|---|---|
| USD | debit | 607 | 924,599.06 |
| USD | credit | 225 | 429,393.05 |
| CDF | debit | 243 | 813,673,745.00 |
| CDF | credit | 83 | 409,354,966.00 |

Largest current orgs: `seed_org_01` 11 properties / 553 ledger rows; `seed_org_02` 5 / 326; `seed_org_03` 4 / 230. Orbit smoke customer orgs are empty. Nhood operating org is empty.

Known leftover from Phase 6 smoke, all on `seed_org_01` and included in the wipe:

- rate `er_e33728c9b35141129f6077951d67cf5e`
- issued unpaid invoice `INV-2026-000002`
- unpaid CDF payment `pay_1797687765997_iipb6iuo_wx7l`

### Why the existing wipe is not usable

`wipeSeedData` only deletes `seed_*` organizations. It would leave 16 non-seed synthetic orgs,  and it deletes `@seed.demo` platform admins. Several finance FKs are `RESTRICT` / `NO ACTION`, so organizations cannot be dropped until children are removed in order. Completed move-out snapshots are immutable on **update**, but **delete** is not blocked by that trigger. Ledger delete is not trigger-blocked.

### Attachments that would be removed

All 89 current storage objects are synthetic operational or probe files, including org-prefixed branding/property/lease photos and `public-media/probe/...`. Platform brand rows currently have null logo URLs. Cleanup deletes objects whose key is org-prefixed, listing/maintenance operational, or the known probe key. User avatar objects under `documents/users/...` stay, because those auth users stay.

---

## 3. Cleanup and reseeding plan

### 3.1 Organization outcome

Remove these 18 synthetic customer organizations after their children are gone:

Haraka direct: `23 Bakongo avenue`, `appartement`, `BB`, `Blessing`, `Camilla & Freres`, `enstech`, `ets`, `Haraka`, `Haraka Property Management`, `jacob`, `jaqueline maison`, `seed_org_01`, `seed_org_02`, `seed_org_03`, `Seeff`.

Orbit smoke customers: `Orbit Smoke Existing 1797433005442`, `Orbit Smoke Invite 1797433005442`, `Orbit Smoke Public 1797433005442`.

Then create or restore this deterministic set:

| Org id | Name | Brand / reseller | Properties |
|---|---|---|---|
| `uat_org_haraka_gestion` | Haraka Gestion Kinshasa | Haraka direct, `reseller_id` null | Résidence Horizon |
| `uat_org_haraka_acacias` | Villa Les Acacias | Haraka direct, landlord self-managed | Villa Les Acacias |
| `uat_org_orbit_palmier` | Orbit Client Palmier | Orbit / Nhood customer, Core Pilot | Résidence Palmier |
| `org_nhood_operating_synthetic` | Nhood Operating (Synthetic) | Orbit / Nhood operating | Immeuble Émeraude, Résidence Bellevue |

Sibling reseller stays without a customer portfolio, for isolation tests.

Haraka direct orgs keep all Core modules. The Orbit customer and operating org use `pkg_nhood_core_pilot`.

### 3.2 Cleanup order

One database transaction for SQL deletes. Storage deletes after a successful SQL commit, then a storage recount. If storage cleanup fails, stop and report; do not seed on top of leftover files.

Delete children before parents. Do not `DELETE FROM organizations` until `NO ACTION` / `RESTRICT` children are gone.

1. Confirm maintenance is still globally enabled. Abort if it is off.
2. Snapshot preserve-set counts: brands, hosts, resellers, packages, entitlements, platform admins, reseller admins, ledger catalogues, maintenance settings, bypass count, operating-org subscription.
3. Invoice applications, line items, email jobs.
4. PawaPay allocations, then PawaPay transactions.
5. Invoices (they restrict ledger events).
6. Move-out charges, inspections, move-outs.
7. Tasks, calendar, messages, conversations, listings, applications, maintenance events/requests, documents rows, import keys/batches, WhatsApp rows, tenant OTPs, tenant/team/owner invitations.
8. Expenses, ledger entries, lease credits/templates/economic terms, payments, leases, tenants.
9. Units, properties, property-service links, service providers, owners, owner-portal rows, exchange rates, org audit logs.
10. SaaS invoices and subscriptions for customer orgs being removed. Keep the operating-org subscription.
11. Memberships, member functions, and team functions for removed orgs. Detach leftover memberships from preserved auth users, except the two Nhood dual-hat memberships on the operating org.
12. Reseller customer invitations and the leftover `Résidence Horizon` provisioning request.
13. Delete the 18 customer organizations.
14. Delete operational storage objects listed in the dry-run.
15. Re-read the preserve set. Abort seed if any preserved count changed, or if maintenance turned off.

Do not delete `platform_admins`, `reseller_admins`, brands, hosts, packages, entitlements, catalogues, or maintenance settings.

### 3.3 Reseed method

Implement a dedicated script after approval, defaulting to dry-run. Execution requires an explicit flag.

Financial rows must be created through existing services, in one finance transaction where the product already does that:

- lease create (`createLease` path / initial charges + deposit posting)
- `issueInvoice` (invoice owns period AR; legacy charge linked, no second receivable)
- `createPaymentWithLedger` / `markPaymentPaidWithLedger`
- `createExpenseWithLedger`
- `appendExchangeRate`
- `amendLeaseEconomics`
- move-out create / complete via `createLeaseMoveOut` and `postMoveOutCompletionLedger`

Do not insert `finance_ledger_entries` by hand. After seed, reconcile:

1. Remaining invoice balances = ledger AR by lease and currency
2. Collected rent = posted `tenant_payment` (never deposits)
3. Deposit liability = posted `deposit_received` minus `deposit_refund`
4. Expenses = posted `operating_expense_charge`
5. USD and CDF stay separate

If reconciliation fails, stop and do not publish the login/testing guides as ready.

Seed only the accounts in section 4. Reuse existing `@seed.demo` role accounts where the email stays the same; create only the missing UAT emails. Restore default team functions on each UAT org. Assign `ADMIN` to landlord1 / pm1 / Palmier manager / Nhood dual-hat operators. Assign `ACCOUNTANT` and `LEASING_AGENT` on Haraka Gestion only.

Determinism rules:

- Fixed as-of date `2026-12-20`
- Fixed ids (`uat_prp_horizon`, `uat_unt_horizon_rdc01`, …)
- No faker, no `Math.random`, no wall-clock ids
- Invoice numbers allocated by the existing per-org yearly sequence after the wipe, so each UAT org starts at `INV-2026-000001`
- Second run against an already seeded UAT dataset must no-op or refuse, not duplicate

Leave unfinished on purpose: vacant units, unpaid December invoices, Palmier arrears, an unpaid CDF receipt on Émeraude, a planned Bellevue move-out, an open Horizon maintenance request, one published listing, and no completed FX cross-currency collection.

Known risk: production mark-paid of a CDF receipt against a USD invoice previously returned HTTP 500 and rolled back. The seed will **not** auto-collect that FX case. Manual testers should attempt it and record the result.

### 3.4 Post-reset checks

- Preserve-set counts unchanged
- Global maintenance still on
- 4 organizations, 5 properties, 26 units
- Ledger reconciliation green
- Role logins reach the expected surface under bypass
- Tenant web-manager access still 403
- Sibling reseller cannot see Nhood customers
- Phase 7 not started

---

## 4. Login guide

Password for `@seed.demo`: `DemoSeed123!` unless that account was rotated.  
Gmail aliases: the password already set on those accounts.  
Haraka: `https://www.harakaproperty.com/login`  
Orbit: `https://orbit-demo.harakaproperty.com/login`  
Maintenance stays on. Use a bypassed or platform-admin account.

### Platform admin → `/admin`

| Email | Expected |
|---|---|
| `marcilungambuyu+admin@gmail.com` | SaaS admin, maintenance toggles, all orgs |
| `admin@seed.demo` | Same |
| `admin2@seed.demo` | Same |

### Reseller admin → Orbit host `/reseller`

| Email | Expected |
|---|---|
| `marcilungambuyu+orbit-reseller@gmail.com` | Nhood customers and packages; workspace switch to operating org |
| `reseller3@seed.demo` | Same |
| `marcilungambuyu+orbit-sibling@gmail.com` | Sibling isolation only; must not see Palmier, Émeraude, or Bellevue |

### Landlord → `/dashboard`

| Email | Organization | Expected |
|---|---|---|
| `landlord1@seed.demo` | Haraka Gestion Kinshasa | Horizon CRUD, can own properties |
| `landlord2@seed.demo` | Villa Les Acacias | Single-property landlord CRUD |

### Property manager / team → `/dashboard`

| Email | Organization | Expected |
|---|---|---|
| `pm1@seed.demo` | Haraka Gestion Kinshasa | Horizon operator, team ADMIN |
| `uat.accountant@seed.demo` | Haraka Gestion Kinshasa | Payments, invoices, reports; no team admin |
| `uat.leasing@seed.demo` | Haraka Gestion Kinshasa | Leases and tenants; no payment recording if the accountant matrix holds |
| `uat.palmier.pm@seed.demo` | Orbit Client Palmier | Palmier only; Orbit host |
| `marcilungambuyu+haraka-isolation@gmail.com` | Haraka Gestion Kinshasa | Haraka org scope only; cannot open Palmier |

Nhood dual-hat operators use the Orbit host, then switch into the operating workspace for Émeraude and Bellevue.

### Owner portal → `/owner-portal`

| Email | Scope |
|---|---|
| `owner1@seed.demo` | Résidence Horizon only |
| `owner2@seed.demo` | Villa Les Acacias only |
| `uat.owner.palmier@seed.demo` | Résidence Palmier only |
| `uat.owner.nhood@seed.demo` | Émeraude and Bellevue only |

Owners are read-only. They must not see another owner's property.

### Tenant → mobile app only

| Email | Lease |
|---|---|
| `tenant1@seed.demo` | Horizon A1, December rent paid |
| `tenant2@seed.demo` | Horizon RDC-02, December unpaid |
| `tenant3@seed.demo` | Villa Les Acacias, December unpaid |
| `uat.tenant.palmier@seed.demo` | Palmier P2, partial October invoice |

Tenants must receive 403 on web-manager.

---

## 5. Property-by-property testing guide

Amounts below are the **seed starting balances**. Manual collections during UAT will change them. USD and CDF are never added together without a historical rate. Deposits are liabilities, not income.

Due day for seeded leases: the 5th. December invoices are overdue on 2026-12-20.

### 5.1 Résidence Horizon

Org: Haraka Gestion Kinshasa. Mixed-use, 10 units, Gombe, Kinshasa. Owner: `owner1`.

| Unit | Class | Rent | Occupancy | Seed finance |
|---|---|---|---|---|
| RDC-01 | retail | 1,200 USD | vacant | Use for a new commercial lease |
| RDC-02 | retail | 1,000 USD | Boutique Kivu (`tenant2`) | Oct–Nov paid; Dec invoice unpaid |
| A1 | residential | 800 USD | Aline Mwamba (`tenant1`) | Oct–Dec paid |
| A2 | residential | 800 USD | Patrick Ilunga | Oct–Nov paid; Dec unpaid |
| A3 | residential | 750 USD | Grâce Kabeya | Oct–Nov paid; Dec unpaid |
| A4 | residential | 750 USD | vacant | Published listing |
| B1 | residential | 900 USD | Moïse Tshibangu | Oct–Dec paid |
| B2 | residential | 900 USD | vacant | Empty for move-in |
| B3 | residential | 850 USD | Nadine Kasongo | Oct–Nov paid; Dec unpaid; open request « Fuite salle de bain » |
| B4 | residential | 850 USD | vacant | Empty |

Starting balances:

- Collected rent: **11,900 USD**
- Closing receivables: **3,400 USD**
- Deposit liability: **10,200 USD**
- Operating expenses: **200 USD** (gardiennage)
- Vacant units: 4

Manual tests: create the RDC-01 lease, collect one unpaid December invoice, resolve the B3 request, confirm owner1 sees Horizon only, confirm listing on A4.

### 5.2 Villa Les Acacias

Org: Villa Les Acacias. Single-unit residential. Landlord `landlord2`. Owner portal `owner2`. Tenant `tenant3` (Josué Mbala).

- Rent 1,500 USD, deposit 3,000 USD, lease from 2026-09-01
- Sep–Nov rent paid; December invoice issued and unpaid
- Collected rent: **4,500 USD**
- Receivable: **1,500 USD**
- Deposit liability: **3,000 USD**
- Expenses: **0**

Manual tests: record December payment as landlord2; confirm a second property cannot be added if the single-unit rule still applies; confirm owner2 cannot see Horizon.

### 5.3 Résidence Palmier

Org: Orbit Client Palmier, independent Nhood customer. Manager `uat.palmier.pm`. Owner `uat.owner.palmier`. Five apartments.

| Unit | Rent | Seed finance |
|---|---|---|
| P1 | 500 USD | Oct–Dec unpaid; deposit 1,000 received; AR 1,500 |
| P2 | 500 USD | Oct invoice 500, paid 200, remaining 300; Nov and Dec unpaid; AR 1,300 |
| P3 | 450 USD | Oct paid; Nov paid 150 of 450; Dec unpaid; AR 750 |
| P4 | 450 USD | Oct–Dec paid |
| P5 | 450 USD | vacant |

Starting balances:

- Collected rent: **2,150 USD**
- Receivables: **3,550 USD**
- Deposit liability: **3,800 USD**
- Partial invoices: P2 October, P3 November

Manual tests: complete P2 October, collect a P1 month, create a P5 lease, confirm Haraka landlord1 cannot open this org, confirm sibling reseller cannot see it.

### 5.4 Immeuble Émeraude

Org: Nhood Operating. Six apartments. Dual-hat Nhood operator. Owner `uat.owner.nhood`.

Rate book, append-only:

- 2026-09-01: 1 USD = 2,200 CDF
- 2026-11-01: 1 USD = 2,300 CDF
- 2026-12-01: 1 USD = 2,250 CDF

No rate exists before 2026-09-01, so a conversion dated earlier must fail closed.

| Unit | Rent | Seed finance |
|---|---|---|
| E1 | 400 USD | Oct–Nov paid; Dec unpaid |
| E2 | 880,000 CDF | Oct CDF collected under the 2,200 rate; Nov CDF collected under the 2,300 rate; Dec unpaid |
| E3 | 400 USD | Oct–Nov paid; Dec USD invoice unpaid; unpaid receipt **450,000 CDF** created for manual FX collection |
| E4 | 350 USD | Oct–Dec paid |
| E5 / E6 | 400 USD | vacant |

Starting balances:

- Collected: **2,650 USD** and **1,760,000 CDF**
- Receivables: **800 USD** and **880,000 CDF**
- Deposits: **2,300 USD** and **1,760,000 CDF**
- Expenses: **230 USD** and **460,000 CDF**

Manual tests: grouped USD/CDF reports; converted consolidated total; attempt to mark the E3 CDF receipt paid against the USD December invoice and record original CDF, rate, converted USD, and remaining balance. If mark-paid still returns HTTP 500, stop and keep the invoice unpaid. Do not retry in a loop.

E2 historical collections are same-currency CDF. They prove rate-book history and CDF books. They are not the cross-currency settlement case.

### 5.5 Résidence Bellevue

Org: Nhood Operating. Four apartments.

| Unit | Seed scenario |
|---|---|
| C1 | Rent amended from 600 to 650 USD on 2026-11-01. Oct 600 paid; Nov 650 paid; Dec 650 unpaid. Deposit 1,200 held. Amendment history visible. |
| C2 | Active lease, Oct–Nov paid, Dec 600 unpaid, deposit 1,200 held, **planned** move-out dated 2027-01-15. Not closed. |
| C3 | Lease ended 2026-11-30. Move-out **completed**. Deposit 1,100: refund 800 posted, retention 300. Current product posts the refund only; retention is not income. Remaining deposit liability **300 USD**. Unit vacant. Snapshot immutable. |
| C4 | Vacant, never leased. Use for a new lease and deposit collection. |

Starting balances:

- Collected rent: **3,550 USD**
- Receivables: **1,250 USD**
- Deposit liability: **2,700 USD** (1,200 + 1,200 + 300)

Manual tests: inspect C1 amendment history and confirm October was not rewritten; confirm C2 planned move-out, then cancel or complete it; confirm C3 snapshot cannot be edited; create C4 lease and collect deposit as liability.

### 5.6 Combined Nhood operating books

Émeraude + Bellevue, starting seed:

| Figure | USD | CDF |
|---|---|---|
| Collected rent | 6,200 | 1,760,000 |
| Receivables | 2,050 | 880,000 |
| Deposit liability | 5,000 | 1,760,000 |
| Expenses | 230 | 460,000 |

Haraka reports must not include these Orbit figures. Palmier reports must not include operating-org figures.

---

## 6. Execution record (2026-12-20)

The cleanup plan was approved and executed against Supabase project `limhbsmlftgiaqxpoxkf`.

Command:

```bash
TZ=UTC node --experimental-transform-types --import ./apps/web-manager/scripts/uat-reset/register-ts.mjs apps/web-manager/scripts/uat-reset/run.mjs
TZ=UTC node --experimental-transform-types --import ./apps/web-manager/scripts/uat-reset/register-ts.mjs apps/web-manager/scripts/uat-reset/run.mjs --execute --confirm-live-synthetic-reset
```

The first execute attempt stopped during cleanup because deleting `lease_charge_templates` nulls `payments.source_lease_charge_template_id` and collides with `idx_payments_lease_charge_period_source`. The cleanup transaction rolled back. The delete order was corrected so payments are removed before charge templates.

The first successful wipe and seed posted collected rent, deposits, and expenses correctly, but first-month invoices stayed unpaid. `node-pg` maps a day-1 `DATE` through local time, and allocation then looked up the previous month. That incomplete dataset was wiped and reseeded. Rent due dates now use the 5th, rent payments store `charge_period`, and allocation uses the known period.

Post-reset checks:

- Preserve-set unchanged: 2 brands, 7 hosts, 2 resellers, 3 reseller admins, 3 packages, 24 entitlements, 3 platform admins, 6 platform audit logs, operating org and subscription kept
- Global maintenance still on; anonymous Haraka and Orbit `/dashboard` rewrite to `/maintenance`
- 4 organizations, 5 properties, 26 units, 18 leases
- Ledger AR matches invoice remaining balances for every org, lease, and currency
- No posted `fee_charge`; deposits have no invoice applications and no `tenant_payment` rows
- C3 completed with refund 800, retention 300, closure snapshot hash present
- Starting books match section 5
- Operational storage objects removed; 2 user avatar objects under `documents/users/` kept
- Bypass list resynced to the UAT login matrix; platform admins stay off the allowlist
- Leftover `@seed.demo` accounts `landlord3`, `pm2`, `owner3`, and `tenant4`–`tenant8` remain as auth users with no organization membership
- Role probes: landlord, owner, Palmier manager, accountant, leasing, tenant mobile lease, and Nhood dual-hat operator after workspace switch reached the expected scope. Tenant manager API returned 403. Sibling reseller password was not available in this pass.

Known remaining items:

- E3 unpaid 450,000 CDF receipt is ready for the manual FX collection test. The earlier CDF mark-paid HTTP 500 is still undiagnosed.
- Product mark-paid can still miss a day-1 due date when the process timezone is not UTC. Seeded rent uses due day 5.
- Phase 7 was not started.
