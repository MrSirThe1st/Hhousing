import { afterAll, describe, expect, it } from "vitest";
import { Pool, type PoolClient } from "pg";
import {
  allocatePaymentToInvoiceOnClient,
  createPostgresFinanceLedgerRepository,
  createPostgresPaymentRepository
} from "@hhousing/data-access";
import { paymentChargePeriod } from "../finance/finance-write-transaction";
import { loadPortabilityExport } from "../exports/load-portability-export";
import { commitMigration, ImportRejected } from "./csv-migration";
import { createBoundImportWriter } from "./csv-migration-writer";

const databaseUrl = process.env.PHASE5_ISOLATED_DATABASE_URL;
const describeIsolated = databaseUrl ? describe : describe.skip;

const propertiesCsv = [
  "external_key,name,address,city,country_code,property_type,use_class",
  "b1,Immeuble Les Palmiers,12 Avenue du Commerce,Kinshasa,CD,multi_unit,mixed_use"
].join("\n");
const unitsCsv = [
  "external_key,property_external_key,unit_number,monthly_rent_amount,deposit_amount,currency_code,use_class",
  "u1,b1,RDC,1500,0,USD,retail"
].join("\n");
const tenantsCsv = [
  "external_key,full_name,email,phone",
  "t1,Amina Kabila,amina@example.test,+243800000001"
].join("\n");
const leasesCsv = [
  "external_key,unit_external_key,tenant_external_key,start_date,end_date,monthly_rent_amount,currency_code,due_day_of_month,deposit_amount",
  "l1,u1,t1,2026-01-01,,1500,USD,5,0"
].join("\n");
const openingCsv = [
  "external_key,lease_external_key,kind,amount,currency_code,period,issue_date,due_date",
  "ob-usd,l1,receivable,250,USD,2026-01,2026-01-01,2026-01-05",
  "ob-cdf,l1,deposit_liability,100,CDF,,2026-01-01,2026-01-01"
].join("\n");

function createId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "")}`;
}

async function importCsv(client: PoolClient, organizationId: string, idempotencyKey: string, opening = openingCsv) {
  const writer = createBoundImportWriter(client, organizationId, "user-phase5");
  return commitMigration({
    organizationId,
    userId: "user-phase5",
    createId,
    writer,
    request: {
      idempotencyKey,
      propertiesCsv,
      unitsCsv,
      tenantsCsv,
      leasesCsv,
      openingBalancesCsv: opening
    }
  });
}

describeIsolated("phase 5 isolated database", () => {
  const pool = new Pool({ connectionString: databaseUrl, max: 4 });
  const organizationId = `org_phase5_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const otherOrganizationId = `${organizationId}_b`;

  afterAll(async () => {
    await pool.end();
  });

  it("imports opening balances atomically, collects the receivable, and replays without a second post", async () => {
    const client = await pool.connect();
    try {
      await client.query(`
        alter table organizations
          add column if not exists registration_number text,
          add column if not exists vat_number text,
          add column if not exists capital text,
          add column if not exists country text,
          add column if not exists city text,
          add column if not exists state text,
          add column if not exists zip_code text
      `);
      await client.query(
        `insert into organizations (id, name) values ($1, $1), ($2, $2)`,
        [organizationId, otherOrganizationId]
      );
      await client.query(
        `insert into owners (id, organization_id, name, full_name, owner_type)
         values ($1, $2, 'Phase 5 isolated', 'Phase 5 isolated', 'organization')`,
        [`own_${organizationId}`, organizationId]
      );

      const bad = await pool.connect();
      try {
        await bad.query("begin");
        await expect(importCsv(bad, organizationId, "idem-bad-currency", [
          "external_key,lease_external_key,kind,amount,currency_code,period,issue_date,due_date",
          "ob-bad,l1,receivable,10,EUR,2026-01,2026-01-01,2026-01-05"
        ].join("\n"))).rejects.toBeInstanceOf(ImportRejected);
        await bad.query("rollback");
      } finally {
        bad.release();
      }
      const untouched = await client.query("select count(*)::int as count from properties where organization_id = $1", [organizationId]);
      expect(untouched.rows[0].count).toBe(0);

      await client.query("begin");
      let report: Awaited<ReturnType<typeof importCsv>>;
      try {
        report = await importCsv(client, organizationId, "idem-open-1");
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
      expect(report.receivables).toBe(1);
      expect(report.deposits).toBe(1);

      const invoice = await client.query(
        `select id, currency_code, total_amount::float, amount_paid::float, status, period
         from invoices where organization_id = $1`,
        [organizationId]
      );
      const receivableKey = await client.query(
        `select internal_id from data_import_keys
         where organization_id = $1 and entity_kind = 'opening_balance' and external_key = 'ob-usd'`,
        [organizationId]
      );
      expect(receivableKey.rows[0]?.internal_id).toBe(invoice.rows[0]?.id);
      expect(invoice.rows).toEqual([
        expect.objectContaining({ currency_code: "USD", total_amount: 250, amount_paid: 0, status: "issued", period: "2026-01" })
      ]);
      const deposit = await client.query(
        `select currency_code, amount::float, status, payment_kind
         from payments where organization_id = $1 and payment_kind = 'deposit'`,
        [organizationId]
      );
      expect(deposit.rows).toEqual([
        expect.objectContaining({ currency_code: "CDF", amount: 100, status: "paid", payment_kind: "deposit" })
      ]);
      const ledger = await client.query(
        `select category_code, currency_code, entry_type
         from finance_ledger_entries where organization_id = $1 order by category_code`,
        [organizationId]
      );
      expect(ledger.rows.map((row) => row.category_code).sort()).toEqual(["deposit_received", "rent_charge"]);
      expect(ledger.rows.find((row) => row.category_code === "rent_charge")?.currency_code).toBe("USD");
      expect(ledger.rows.find((row) => row.category_code === "deposit_received")?.currency_code).toBe("CDF");

      const replay = await pool.connect();
      try {
        await replay.query("begin");
        const again = await importCsv(replay, organizationId, "idem-open-1");
        await replay.query("commit");
        expect(again.replayed).toBe(true);
      } finally {
        replay.release();
      }
      const invoiceCount = await client.query("select count(*)::int as count from invoices where organization_id = $1", [organizationId]);
      expect(invoiceCount.rows[0].count).toBe(1);

      const paymentId = `pay_${crypto.randomUUID().replace(/-/g, "")}`;
      const lease = await client.query("select id, tenant_id from leases where organization_id = $1", [organizationId]);
      await client.query(
        `insert into payments (
           id, organization_id, lease_id, tenant_id, amount, currency_code, due_date, status, payment_kind, charge_period
         ) values ($1, $2, $3, $4, 250, 'USD', '2026-01-05', 'pending', 'rent', null)`,
        [paymentId, organizationId, lease.rows[0].id, lease.rows[0].tenant_id]
      );
      const payments = createPostgresPaymentRepository(client);
      const paid = await payments.markPaymentPaid({
        paymentId,
        organizationId,
        paidDate: "2026-01-05"
      });
      expect(paid?.chargePeriod).toBeNull();
      const allocated = await allocatePaymentToInvoiceOnClient(client, {
        organizationId,
        paymentId,
        leaseId: lease.rows[0].id,
        tenantId: lease.rows[0].tenant_id,
        amount: 250,
        currencyCode: "USD",
        dueDate: "2026-01-05",
        paidDate: "2026-01-05",
        period: paymentChargePeriod(paid!)
      });
      expect(allocated.unmatched).toBe(false);
      const ledgerRepo = createPostgresFinanceLedgerRepository(client);
      await ledgerRepo.postEntry({
        publicId: `fle_${paymentId}_paid`,
        organizationId,
        leaseId: lease.rows[0].id,
        tenantId: lease.rows[0].tenant_id,
        paymentId,
        sourceType: "payment",
        sourceId: `${paymentId}:payment`,
        entryType: "payment",
        categoryCode: "tenant_payment",
        accountCode: "tenant_receivable",
        direction: "credit",
        amount: 250,
        currencyCode: "USD",
        effectiveDate: "2026-01-05"
      });
      const collected = await client.query("select amount_paid::float as amount_paid, status from invoices where organization_id = $1", [organizationId]);
      expect(collected.rows[0].amount_paid).toBe(250);
      expect(collected.rows[0].status).toBe("paid");
      const paymentCredits = await client.query(
        `select count(*)::int as count from finance_ledger_entries
         where organization_id = $1 and source_id = $2 and category_code = 'tenant_payment' and status = 'posted'`,
        [organizationId, `${paymentId}:payment`]
      );
      expect(paymentCredits.rows[0].count).toBe(1);
      const duplicate = await allocatePaymentToInvoiceOnClient(client, {
        organizationId,
        paymentId,
        leaseId: lease.rows[0].id,
        tenantId: lease.rows[0].tenant_id,
        amount: 250,
        currencyCode: "USD",
        dueDate: "2026-01-05",
        paidDate: "2026-01-05",
        period: paymentChargePeriod(paid!)
      });
      expect(duplicate.appliedAmount).toBe(0);
      await ledgerRepo.postEntry({
        publicId: `fle_${paymentId}_paid_again`,
        organizationId,
        leaseId: lease.rows[0].id,
        tenantId: lease.rows[0].tenant_id,
        paymentId,
        sourceType: "payment",
        sourceId: `${paymentId}:payment`,
        entryType: "payment",
        categoryCode: "tenant_payment",
        accountCode: "tenant_receivable",
        direction: "credit",
        amount: 250,
        currencyCode: "USD",
        effectiveDate: "2026-01-05"
      });
      const collectedAgain = await client.query("select amount_paid::float as amount_paid from invoices where organization_id = $1", [organizationId]);
      expect(collectedAgain.rows[0].amount_paid).toBe(250);
      const paymentCreditsAgain = await client.query(
        `select count(*)::int as count from finance_ledger_entries
         where organization_id = $1 and source_id = $2 and category_code = 'tenant_payment' and status = 'posted'`,
        [organizationId, `${paymentId}:payment`]
      );
      expect(paymentCreditsAgain.rows[0].count).toBe(1);

      const depositId = `pay_dep_${crypto.randomUUID().replace(/-/g, "")}`;
      await client.query(
        `insert into payments (
           id, organization_id, lease_id, tenant_id, amount, currency_code, due_date, status, payment_kind, paid_date
         ) values ($1, $2, $3, $4, 100, 'USD', '2026-01-05', 'paid', 'deposit', '2026-01-05')`,
        [depositId, organizationId, lease.rows[0].id, lease.rows[0].tenant_id]
      );
      const afterDeposit = await client.query("select amount_paid::float as amount_paid from invoices where organization_id = $1", [organizationId]);
      expect(afterDeposit.rows[0].amount_paid).toBe(250);
    } finally {
      client.release();
    }
  });

  it("lets one of two concurrent imports commit and the other replay", async () => {
    const concurrentOrg = `${organizationId}_c`;
    const setup = await pool.connect();
    try {
      await setup.query(`insert into organizations (id, name) values ($1, $1)`, [concurrentOrg]);
      await setup.query(
        `insert into owners (id, organization_id, name, full_name, owner_type) values ($1, $2, 'Phase 5 concurrent', 'Phase 5 concurrent', 'organization')`,
        [`own_${concurrentOrg}`, concurrentOrg]
      );
    } finally {
      setup.release();
    }

    const run = async () => {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const report = await importCsv(client, concurrentOrg, "idem-concurrent");
        await client.query("commit");
        return report.replayed === true;
      } catch (error) {
        await client.query("rollback");
        throw error;
      } finally {
        client.release();
      }
    };
    const results = await Promise.all([run(), run()]);
    expect(results.filter(Boolean)).toHaveLength(1);
    const count = await pool.query("select count(*)::int as count from invoices where organization_id = $1", [concurrentOrg]);
    expect(count.rows[0].count).toBe(1);
  });

  it("exports in-scope financial rows and withholds a user-scoped photo", async () => {
    const client = await pool.connect();
    try {
      const property = await client.query("select id from properties where organization_id = $1", [organizationId]);
      const unit = await client.query("select id from units where organization_id = $1", [organizationId]);
      const lease = await client.query("select id from leases where organization_id = $1", [organizationId]);
      const tenant = await client.query("select id from tenants where organization_id = $1", [organizationId]);
      const outsideProperty = `prp_out_${organizationId}`;
      await client.query(
        `insert into properties (id, organization_id, name, address, city, country_code, property_type, use_class)
         values ($1, $2, 'Hors portefeuille', '1 Rue', 'Kinshasa', 'CD', 'single_unit', 'residential')`,
        [outsideProperty, organizationId]
      );
      await client.query(
        `insert into documents (
           id, organization_id, file_name, file_url, file_size, mime_type, document_type, attachment_type, attachment_id, uploaded_by
         ) values ($1, $2, 'bail.pdf', $3, 120, 'application/pdf', 'lease_agreement', 'lease', $4, 'user-phase5')`,
        [`doc_${organizationId}`, organizationId, `${organizationId}/leases/bail.pdf`, lease.rows[0].id]
      );
      await client.query(
        `insert into documents (
           id, organization_id, file_name, file_url, file_size, mime_type, document_type, attachment_type, attachment_id, uploaded_by
         ) values ($1, $2, 'seed.pdf', 'https://seed.demo/documents/seed.pdf', 80, 'application/pdf', 'lease_agreement', 'lease', $3, 'user-phase5')`,
        [`doc_missing_${organizationId}`, organizationId, lease.rows[0].id]
      );
      await client.query(
        `insert into maintenance_requests (id, organization_id, unit_id, title, description, photo_urls)
         values ($1, $2, $3, 'Fuite', 'Robinet', $4)`,
        [
          `mnt_${organizationId}`,
          organizationId,
          unit.rows[0].id,
          [`${organizationId}/maintenance/user-shared/photo.jpg`, "user-shared/1710000000-abc.jpg"]
        ]
      );
      await client.query(
        `insert into maintenance_requests (id, organization_id, unit_id, title, description, photo_urls)
         values ($1, $2, $3, 'Autre', 'Photo', $4)`,
        [`mnt_other_${organizationId}`, otherOrganizationId, unit.rows[0].id, ["user-shared/1710000000-abc.jpg"]]
      );

      const loaded = await loadPortabilityExport(client, organizationId, [property.rows[0].id]);
      const manifest = loaded.manifest as {
        properties: Array<{ id: string }>;
        invoices: Array<{ currency_code: string }>;
        payments: Array<{ currency_code: string }>;
        ledgerEntries: Array<{ currency_code: string; category_code: string }>;
        withheldPhotos: Array<{ reason: string }>;
        withheldDocuments: Array<{ id: string; reason: string }>;
      };
      expect(manifest.properties.map((row) => row.id)).toEqual([property.rows[0].id]);
      expect(manifest.properties.map((row) => row.id)).not.toContain(outsideProperty);
      expect(manifest.invoices.map((row) => row.currency_code)).toContain("USD");
      expect(manifest.payments.map((row) => row.currency_code)).toContain("CDF");
      expect(manifest.ledgerEntries.map((row) => row.currency_code).sort()).toEqual(["CDF", "USD", "USD"]);
      expect(manifest.ledgerEntries.map((row) => row.category_code).sort()).toEqual([
        "deposit_received",
        "rent_charge",
        "tenant_payment"
      ]);
      expect(loaded.files.some((file) => file.objectPath === `${organizationId}/maintenance/user-shared/photo.jpg`)).toBe(true);
      expect(loaded.files.some((file) => file.objectPath.startsWith("user-shared/"))).toBe(false);
      expect(manifest.withheldPhotos).toEqual([
        expect.objectContaining({ reason: "storage_path_not_organization_scoped" })
      ]);
      expect(loaded.files.some((file) => file.objectPath === `${organizationId}/leases/bail.pdf`)).toBe(true);
      expect(manifest.withheldDocuments).toEqual([
        { id: `doc_missing_${organizationId}`, reason: "document_path_missing" }
      ]);
      expect(loaded.files.some((file) => file.id === `doc_missing_${organizationId}`)).toBe(false);
      expect(tenant.rows.length).toBe(1);
    } finally {
      client.release();
    }
  });
});
