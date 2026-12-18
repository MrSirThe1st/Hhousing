# Orbit demonstration seed (NHO-38)

Do not run this against production. A separate approval is required before any execution, including the Orbit demonstration database.

## What it inserts

Target organization only: `org_nhood_operating_synthetic`.

- Property `prp_nhood_orbit_demo_10`, Immeuble Les Palmiers, 12 Avenue du Commerce, Gombe, Kinshasa, `mixed_use`.
- Ten units: RDC retail in USD, then nine residential units. Floor is part of the unit number.
- One open maintenance request on unit 01.

It does not insert tenants, leases, documents, invoices, payments, or ledger rows. If the property id already exists in that organization, the script rolls back and prints `PHASE5_DEMO_ALREADY_PRESENT`.

## Preconditions

1. Migration `0085_property_unit_use_class.sql` is applied on the target database. The script checks for `properties.use_class` and stops if it is missing.
2. `org_nhood_operating_synthetic` already exists. The script does not create organizations.
3. `DATABASE_URL` is the demonstration database, not production. The script refuses a URL that contains `prod` or `production`, and refuses `NODE_ENV=production` unless `PHASE5_DEMO_ALLOW_REMOTE=1` is also set. That override is not an approval to seed production.

## Dry run

```bash
node apps/web-manager/scripts/seed-phase5-orbit-demo.mjs
```

Expected output starts with `PHASE5_DEMO_DRY_RUN`. No connection is opened.

## Execution (only after approval)

```bash
PHASE5_DEMO_EXECUTE=1 DATABASE_URL="<orbit demonstration url>" node apps/web-manager/scripts/seed-phase5-orbit-demo.mjs
```

Expected output: `PHASE5_DEMO_INSERTED` or `PHASE5_DEMO_ALREADY_PRESENT`.

Platform maintenance mode can stay enabled. Dashboard checks still need a maintenance-bypass user.
