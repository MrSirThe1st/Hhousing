/**
 * Phase 5 NHO-38 — additive French 10-unit mixed-use demo.
 *
 * Does not run unless PHASE5_DEMO_EXECUTE=1 is set, and refuses production-looking
 * DATABASE_URL values. Do not point this at production. See
 * docs/partenership/nhood-orbit/runbooks/phase5-orbit-demo-seed.md.
 *
 * Requires migrations 0085 (use_class) to be applied on the target database.
 * Idempotent on property id prp_nhood_orbit_demo_10.
 */
import pg from "pg";

const PROPERTY_ID = "prp_nhood_orbit_demo_10";
const ORG_ID = "org_nhood_operating_synthetic";

const units = [
  ["unt_nhood_orbit_demo_rdc", "RDC", "retail", 1500, 0, "USD", 0, 120],
  ["unt_nhood_orbit_demo_01", "Etage 1 - 01", "residential", 450, 450, "USD", 2, 68],
  ["unt_nhood_orbit_demo_02", "Etage 1 - 02", "residential", 480, 480, "USD", 2, 72],
  ["unt_nhood_orbit_demo_03", "Etage 2 - 01", "residential", 500, 500, "USD", 3, 85],
  ["unt_nhood_orbit_demo_04", "Etage 2 - 02", "residential", 420, 420, "USD", 1, 48],
  ["unt_nhood_orbit_demo_05", "Etage 3 - 01", "residential", 460, 460, "USD", 2, 70],
  ["unt_nhood_orbit_demo_06", "Etage 3 - 02", "residential", 390, 390, "USD", 1, 42],
  ["unt_nhood_orbit_demo_07", "Etage 4 - 01", "residential", 510, 510, "USD", 3, 90],
  ["unt_nhood_orbit_demo_08", "Etage 4 - 02", "residential", 440, 440, "USD", 2, 66],
  ["unt_nhood_orbit_demo_09", "Etage 5 - 01", "residential", 470, 470, "USD", 2, 74]
];

function assertSafeDatabaseUrl(databaseUrl) {
  const lowered = databaseUrl.toLowerCase();
  if (lowered.includes("prod") || lowered.includes("production")) {
    throw new Error("Refusing a production-looking DATABASE_URL.");
  }
}

async function main() {
  if (process.env.PHASE5_DEMO_EXECUTE !== "1") {
    console.log("PHASE5_DEMO_DRY_RUN");
    console.log(`Would insert ${PROPERTY_ID} into ${ORG_ID} when PHASE5_DEMO_EXECUTE=1 and 0085 is applied.`);
    console.log("No database connection was opened.");
    return;
  }

  const databaseUrl = process.env.DATABASE_URL ?? "";
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required to execute the demo seed.");
  }
  assertSafeDatabaseUrl(databaseUrl);
  if (process.env.NODE_ENV === "production" && process.env.PHASE5_DEMO_ALLOW_REMOTE !== "1") {
    throw new Error("Refusing NODE_ENV=production without PHASE5_DEMO_ALLOW_REMOTE=1.");
  }

  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const column = await client.query(
      `select 1 from information_schema.columns
       where table_name = 'properties' and column_name = 'use_class'`
    );
    if (column.rowCount !== 1) {
      throw new Error("properties.use_class is missing. Apply 0085 before executing this seed.");
    }

    await client.query("begin");
    const existing = await client.query(`select id from properties where id = $1 and organization_id = $2`, [PROPERTY_ID, ORG_ID]);
    if (existing.rowCount === 1) {
      await client.query("rollback");
      console.log("PHASE5_DEMO_ALREADY_PRESENT");
      return;
    }

    const org = await client.query(`select id from organizations where id = $1`, [ORG_ID]);
    if (org.rowCount !== 1) {
      throw new Error(`${ORG_ID} was not found. This seed does not create organizations.`);
    }

    await client.query(
      `insert into properties (
         id, organization_id, name, address, city, country_code, status, property_type, use_class
       ) values ($1, $2, $3, $4, $5, 'CD', 'active', 'multi_unit', 'mixed_use')`,
      [PROPERTY_ID, ORG_ID, "Immeuble Les Palmiers", "12 Avenue du Commerce, Gombe", "Kinshasa"]
    );

    for (const [id, unitNumber, useClass, rent, deposit, currency, bedrooms, size] of units) {
      await client.query(
        `insert into units (
           id, organization_id, property_id, unit_number, use_class,
           monthly_rent_amount, deposit_amount, currency_code, bedroom_count, size_sqm, status
         ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'vacant')`,
        [id, ORG_ID, PROPERTY_ID, unitNumber, useClass, rent, deposit, currency, bedrooms, size]
      );
    }

    await client.query(
      `insert into maintenance_requests (
         id, organization_id, unit_id, title, description, priority, status
       ) values (
         'mnt_nhood_orbit_demo_01', $1, 'unt_nhood_orbit_demo_01',
         'Fuite sous l''évier', 'Le locataire signale une fuite au robinet de la cuisine.',
         'medium', 'open'
       )`,
      [ORG_ID]
    );

    await client.query("commit");
    console.log("PHASE5_DEMO_INSERTED");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
