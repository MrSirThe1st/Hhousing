import type { PoolClient } from "pg";
import {
  createPostgresFinanceLedgerRepository,
  createPostgresInvoiceRepository,
  createPostgresOrganizationPropertyUnitRepository,
  createPostgresPaymentRepository,
  createPostgresTenantLeaseRepository,
  findLegacyPeriodChargeOnClient,
  hasIssuedInvoiceForPeriodOnClient
} from "@hhousing/data-access";
import { postLedgerAfterPaymentCreated } from "../finance/post-payment-ledger";
import { ImportRejected, type ImportWriter, type MigrationReport } from "./csv-migration";

function ledgerPublicId(): string {
  return `fle_${crypto.randomUUID().replace(/-/g, "")}`;
}

function isPgError(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === code;
}

export class ImportSchemaNotReady extends Error {
  constructor() {
    super("IMPORT_SCHEMA_NOT_READY");
  }
}

export function createBoundImportWriter(client: PoolClient, organizationId: string, userId: string | null): ImportWriter {
  const properties = createPostgresOrganizationPropertyUnitRepository(client);
  const leaseRepo = createPostgresTenantLeaseRepository(client);
  const invoices = createPostgresInvoiceRepository(client as unknown as Parameters<typeof createPostgresInvoiceRepository>[0]);
  const paymentRepo = createPostgresPaymentRepository(client);
  const ledger = createPostgresFinanceLedgerRepository(client);
  const batchId = `imp_${crypto.randomUUID().replace(/-/g, "")}`;
  let batchReady = false;

  return {
    async findCommittedBatch(orgId, idempotencyKey) {
      try {
        await client.query(`select pg_advisory_xact_lock(hashtext($1))`, [
          `import:${orgId}:${idempotencyKey}`
        ]);
        const result = await client.query<{ report: MigrationReport }>(
          `select report from data_import_batches
           where organization_id = $1
             and idempotency_key = $2
             and coalesce(report->>'pending', 'false') <> 'true'
           limit 1`,
          [orgId, idempotencyKey]
        );
        if (result.rows[0]?.report) {
          return result.rows[0].report;
        }
        await client.query(
          `insert into data_import_batches (id, organization_id, idempotency_key, status, report, created_by_user_id)
           values ($1, $2, $3, 'committed', '{"pending":true}'::jsonb, $4)`,
          [batchId, orgId, idempotencyKey, userId]
        );
        batchReady = true;
        return null;
      } catch (error) {
        if (isPgError(error, "42P01")) throw new ImportSchemaNotReady();
        if (isPgError(error, "23505")) {
          const raced = await client.query<{ report: MigrationReport }>(
            `select report from data_import_batches
             where organization_id = $1 and idempotency_key = $2
             limit 1`,
            [orgId, idempotencyKey]
          );
          if (raced.rows[0]?.report && raced.rows[0].report.replayed !== undefined) {
            return raced.rows[0].report;
          }
        }
        throw error;
      }
    },
    async reserveKey(orgId, entityKind, externalKey, internalId) {
      if (!batchReady) {
        throw new ImportSchemaNotReady();
      }
      try {
        await client.query(
          `insert into data_import_keys (organization_id, entity_kind, external_key, internal_id, batch_id)
           values ($1, $2, $3, $4, $5)`,
          [orgId, entityKind, externalKey, internalId, batchId]
        );
      } catch (error) {
        if (isPgError(error, "23505")) {
          throw new ImportRejected([{
            sheet: entityKind,
            row: 0,
            field: "external_key",
            message: `duplicate ${entityKind} external_key ${externalKey}`
          }]);
        }
        throw error;
      }
    },
    async createProperty(row, id) {
      const owners = await properties.listOwners(organizationId);
      const owner = owners.find((item) => item.ownerType === "organization") ?? owners[0];
      if (!owner) {
        throw new ImportRejected([{ sheet: "properties", row: row.row, field: "owner", message: "organization owner is missing" }]);
      }
      await properties.createProperty({
        id,
        organizationId,
        name: row.name,
        address: row.address,
        city: row.city,
        countryCode: row.countryCode,
        ownerId: owner.id,
        propertyType: row.propertyType,
        useClass: row.useClass,
        yearBuilt: null,
        photoUrls: [],
        ownerName: owner.name,
        ownerType: owner.ownerType
      });
    },
    async createUnit(row, id, propertyId) {
      await properties.createUnit({
        id,
        organizationId,
        propertyId,
        unitNumber: row.unitNumber,
        monthlyRentAmount: row.monthlyRentAmount,
        depositAmount: row.depositAmount,
        currencyCode: row.currencyCode,
        bedroomCount: row.bedroomCount,
        bathroomCount: row.bathroomCount,
        sizeSqm: row.sizeSqm,
        amenities: [],
        features: [],
        useClass: row.useClass
      });
    },
    async createTenant(row, id) {
      await leaseRepo.createTenant({
        id,
        organizationId,
        authUserId: null,
        fullName: row.fullName,
        email: row.email,
        phone: row.phone,
        dateOfBirth: null,
        photoUrl: null,
        employmentStatus: null,
        jobTitle: null,
        monthlyIncome: null,
        numberOfOccupants: null
      });
    },
    async findTenantEmail(orgId, email) {
      const result = await client.query(
        `select id from tenants where organization_id = $1 and lower(email) = lower($2) limit 1`,
        [orgId, email]
      );
      return (result.rowCount ?? 0) > 0;
    },
    async createLease(row, id, unitId, tenantId) {
      await leaseRepo.createLease({
        id,
        organizationId,
        unitId,
        tenantId,
        startDate: row.startDate,
        endDate: row.endDate,
        monthlyRentAmount: row.monthlyRentAmount,
        currencyCode: row.currencyCode,
        termType: row.endDate ? "fixed" : "month_to_month",
        fixedTermMonths: null,
        autoRenewToMonthly: false,
        paymentFrequency: "monthly",
        paymentStartDate: row.startDate,
        dueDayOfMonth: row.dueDayOfMonth,
        depositAmount: row.depositAmount,
        moveInMode: "standard",
        depositSettledExternally: false,
        depositSettledNote: null,
        status: "active",
        signedAt: row.startDate,
        signingMethod: "physical",
        charges: []
      });
    },
    async issueReceivable(row, leaseId) {
      if (!row.period) {
        throw new ImportRejected([{ sheet: "opening_balances", row: row.row, field: "period", message: "period is required" }]);
      }
      const invoiceClient = client as unknown as Parameters<typeof findLegacyPeriodChargeOnClient>[0];
      const legacy = await findLegacyPeriodChargeOnClient(invoiceClient, organizationId, leaseId, row.period);
      if (legacy) {
        throw new ImportRejected([{
          sheet: "opening_balances",
          row: row.row,
          field: "period",
          message: "a payment charge already exists for this lease and period; opening receivable was not posted"
        }]);
      }
      if (await hasIssuedInvoiceForPeriodOnClient(invoiceClient, organizationId, leaseId, row.period)) {
        throw new ImportRejected([{
          sheet: "opening_balances",
          row: row.row,
          field: "period",
          message: "an invoice already exists for this lease and period"
        }]);
      }
      const issued = await invoices.issueInvoice({
        organizationId,
        leaseId,
        period: row.period,
        issueDate: row.issueDate,
        dueDate: row.dueDate,
        currencyCode: row.currencyCode,
        totalAmount: row.amount,
        lines: [{
          lineType: "rent",
          description: "Solde d'ouverture",
          amount: row.amount,
          currencyCode: row.currencyCode,
          sourceLeaseChargeTemplateId: null,
          sortOrder: 0
        }],
        createLedgerPublicId: ledgerPublicId,
        createdByUserId: userId
      });
      return issued.invoice.id;
    },
    async postDepositLiability(row, leaseId, tenantId, paymentId) {
      const payment = await paymentRepo.createPayment({
        id: paymentId,
        organizationId,
        leaseId,
        tenantId,
        amount: row.amount,
        currencyCode: row.currencyCode,
        dueDate: row.dueDate,
        note: "Solde d'ouverture — dépôt",
        paymentKind: "deposit",
        billingFrequency: "one_time",
        sourceLeaseChargeTemplateId: null,
        isInitialCharge: true,
        status: "paid",
        paidDate: row.issueDate
      });
      await postLedgerAfterPaymentCreated({
        payment,
        ledger,
        createPublicId: ledgerPublicId,
        createdByUserId: userId
      });
    },
    async saveBatch(orgId, idempotencyKey, report) {
      await client.query(
        `update data_import_batches
         set report = $4::jsonb
         where id = $1 and organization_id = $2 and idempotency_key = $3`,
        [batchId, orgId, idempotencyKey, JSON.stringify(report)]
      );
    }
  };
}
