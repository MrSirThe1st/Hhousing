import { describe, expect, it } from "vitest";
import { commitMigration, ImportRejected, type ImportWriter, type MigrationReport } from "./csv-migration";

const propertiesCsv = [
  "external_key,name,address,city,country_code,property_type,use_class",
  "p1,Immeuble Les Palmiers,12 Avenue du Commerce,Kinshasa,CD,multi_unit,mixed_use"
].join("\n");

const unitsCsv = [
  "external_key,property_external_key,unit_number,monthly_rent_amount,deposit_amount,currency_code,use_class",
  "u1,p1,RDC,800,0,USD,retail"
].join("\n");

const tenantsCsv = [
  "external_key,full_name,email,phone",
  "t1,Amina Kabila,amina@example.com,+243800000001"
].join("\n");

const leasesCsv = [
  "external_key,unit_external_key,tenant_external_key,start_date,end_date,monthly_rent_amount,currency_code,due_day_of_month,deposit_amount",
  "l1,u1,t1,2026-01-01,,800,USD,5,0"
].join("\n");

const openingCsv = [
  "external_key,lease_external_key,kind,amount,currency_code,period,issue_date,due_date",
  "ob1,l1,receivable,250,USD,2025-12,2025-12-01,2025-12-05",
  "ob2,l1,deposit_liability,400,CDF,,2025-12-01,2025-12-01"
].join("\n");

function writer(overrides: Partial<ImportWriter> = {}): ImportWriter & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    findCommittedBatch: async () => null,
    reserveKey: async (_org, kind, _externalKey, internalId) => {
      calls.push(`key:${kind}:${internalId}`);
    },
    createProperty: async () => {
      calls.push("property");
    },
    createUnit: async () => {
      calls.push("unit");
    },
    createTenant: async () => {
      calls.push("tenant");
    },
    findTenantEmail: async () => false,
    createLease: async () => {
      calls.push("lease");
    },
    issueReceivable: async (row) => {
      calls.push(`receivable:${row.currencyCode}:${row.amount}`);
      return "inv_issued_1";
    },
    postDepositLiability: async (row) => {
      calls.push(`deposit:${row.currencyCode}:${row.amount}`);
    },
    saveBatch: async () => {
      calls.push("save");
    },
    ...overrides
  };
}

describe("csv migration", () => {
  it("rejects an invalid currency before any write", async () => {
    const fake = writer();
    await expect(commitMigration({
      organizationId: "org_1",
      userId: "user_1",
      createId: (prefix) => `${prefix}_1`,
      request: {
        idempotencyKey: "batch-0001",
        openingBalancesCsv: openingCsv.replace("USD", "EUR")
      },
      writer: fake
    })).rejects.toBeInstanceOf(ImportRejected);
    expect(fake.calls).toEqual([]);
  });

  it("posts a receivable invoice and a deposit liability in one commit", async () => {
    const fake = writer();
    const report = await commitMigration({
      organizationId: "org_1",
      userId: "user_1",
      createId: (prefix) => `${prefix}_1`,
      request: {
        idempotencyKey: "batch-0001",
        propertiesCsv,
        unitsCsv,
        tenantsCsv,
        leasesCsv,
        openingBalancesCsv: openingCsv
      },
      writer: fake
    });
    expect(report.receivables).toBe(1);
    expect(report.deposits).toBe(1);
    expect(report.replayed).toBe(false);
    expect(fake.calls).toContain("receivable:USD:250");
    expect(fake.calls).toContain("key:opening_balance:inv_issued_1");
    expect(fake.calls).not.toContain("key:opening_balance:inv_1");
    expect(fake.calls).toContain("deposit:CDF:400");
    expect(fake.calls.at(-1)).toBe("save");
  });

  it("returns the stored report on replay and does not post again", async () => {
    const stored: MigrationReport = {
      replayed: false,
      properties: 1,
      units: 1,
      tenants: 1,
      leases: 1,
      receivables: 1,
      deposits: 1,
      errors: []
    };
    const fake = writer({
      findCommittedBatch: async () => stored
    });
    const report = await commitMigration({
      organizationId: "org_1",
      userId: "user_1",
      createId: (prefix) => `${prefix}_1`,
      request: {
        idempotencyKey: "batch-0001",
        propertiesCsv,
        unitsCsv,
        tenantsCsv,
        leasesCsv,
        openingBalancesCsv: openingCsv
      },
      writer: fake
    });
    expect(report.replayed).toBe(true);
    expect(fake.calls).toEqual([]);
  });

  it("stops the batch when an external key is already reserved", async () => {
    const fake = writer({
      reserveKey: async () => {
        throw new ImportRejected([{ sheet: "property", row: 0, field: "external_key", message: "duplicate property external_key p1" }]);
      }
    });
    await expect(commitMigration({
      organizationId: "org_1",
      userId: "user_1",
      createId: (prefix) => `${prefix}_1`,
      request: { idempotencyKey: "batch-0002", propertiesCsv },
      writer: fake
    })).rejects.toBeInstanceOf(ImportRejected);
    expect(fake.calls).not.toContain("save");
  });
});
