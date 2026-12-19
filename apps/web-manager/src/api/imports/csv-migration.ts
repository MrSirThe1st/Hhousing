import { csvRecords } from "./parse-csv";

export type OpeningKind = "receivable" | "deposit_liability";

export interface ImportRowError {
  sheet: string;
  row: number;
  field: string;
  message: string;
}

export interface PropertyImportRow {
  row: number;
  externalKey: string;
  name: string;
  address: string;
  city: string;
  countryCode: string;
  propertyType: "single_unit" | "multi_unit";
  useClass: "residential" | "mixed_use";
}

export interface UnitImportRow {
  row: number;
  externalKey: string;
  propertyExternalKey: string;
  unitNumber: string;
  monthlyRentAmount: number;
  depositAmount: number;
  currencyCode: "USD" | "CDF";
  bedroomCount: number | null;
  bathroomCount: number | null;
  sizeSqm: number | null;
  useClass: "residential" | "retail";
}

export interface TenantImportRow {
  row: number;
  externalKey: string;
  fullName: string;
  email: string | null;
  phone: string | null;
}

export interface LeaseImportRow {
  row: number;
  externalKey: string;
  unitExternalKey: string;
  tenantExternalKey: string;
  startDate: string;
  endDate: string | null;
  monthlyRentAmount: number;
  currencyCode: "USD" | "CDF";
  dueDayOfMonth: number;
  depositAmount: number;
}

export interface OpeningBalanceImportRow {
  row: number;
  externalKey: string;
  leaseExternalKey: string;
  kind: OpeningKind;
  amount: number;
  currencyCode: "USD" | "CDF";
  period: string | null;
  issueDate: string;
  dueDate: string;
}

export interface ParsedMigration {
  properties: PropertyImportRow[];
  units: UnitImportRow[];
  tenants: TenantImportRow[];
  leases: LeaseImportRow[];
  openingBalances: OpeningBalanceImportRow[];
  errors: ImportRowError[];
}

export interface MigrationRequest {
  idempotencyKey: string;
  propertiesCsv?: string;
  unitsCsv?: string;
  tenantsCsv?: string;
  leasesCsv?: string;
  openingBalancesCsv?: string;
}

export interface MigrationReport {
  replayed: boolean;
  properties: number;
  units: number;
  tenants: number;
  leases: number;
  receivables: number;
  deposits: number;
  errors: ImportRowError[];
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;

function money(value: string): number | null {
  if (!value) return null;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return Math.round(amount * 100) / 100;
}

function currency(value: string): "USD" | "CDF" | null {
  const code = value.trim().toUpperCase();
  return code === "USD" || code === "CDF" ? code : null;
}

function pushError(errors: ImportRowError[], sheet: string, row: number, field: string, message: string): void {
  errors.push({ sheet, row, field, message });
}

function requireKey(errors: ImportRowError[], seen: Set<string>, sheet: string, row: number, key: string): boolean {
  if (!key) {
    pushError(errors, sheet, row, "external_key", "external_key is required");
    return false;
  }
  const token = `${sheet}:${key}`;
  if (seen.has(token)) {
    pushError(errors, sheet, row, "external_key", "duplicate external_key in file");
    return false;
  }
  seen.add(token);
  return true;
}

export function parseMigrationCsv(input: MigrationRequest): ParsedMigration {
  const errors: ImportRowError[] = [];
  const seen = new Set<string>();
  const properties: PropertyImportRow[] = [];
  const units: UnitImportRow[] = [];
  const tenants: TenantImportRow[] = [];
  const leases: LeaseImportRow[] = [];
  const openingBalances: OpeningBalanceImportRow[] = [];

  if (!input.idempotencyKey.trim()) {
    pushError(errors, "batch", 0, "idempotencyKey", "idempotencyKey is required");
  }

  csvRecords(input.propertiesCsv ?? "").forEach((record, index) => {
    const row = index + 2;
    const externalKey = record.external_key ?? "";
    if (!requireKey(errors, seen, "properties", row, externalKey)) return;
    const propertyType = record.property_type === "single_unit" || record.property_type === "multi_unit"
      ? record.property_type
      : null;
    const useClass = record.use_class === "mixed_use" || record.use_class === "residential"
      ? record.use_class
      : null;
    if (!record.name || !record.address || !record.city || !propertyType || !useClass) {
      pushError(errors, "properties", row, "row", "name, address, city, property_type, and use_class are required");
      return;
    }
    properties.push({
      row,
      externalKey,
      name: record.name,
      address: record.address,
      city: record.city,
      countryCode: (record.country_code || "CD").toUpperCase(),
      propertyType,
      useClass
    });
  });

  const propertyKeys = new Set(properties.map((row) => row.externalKey));

  csvRecords(input.unitsCsv ?? "").forEach((record, index) => {
    const row = index + 2;
    const externalKey = record.external_key ?? "";
    if (!requireKey(errors, seen, "units", row, externalKey)) return;
    const rent = money(record.monthly_rent_amount ?? "");
    const currencyCode = currency(record.currency_code ?? "");
    const useClass = record.use_class === "retail" || record.use_class === "residential" ? record.use_class : null;
    if (!record.property_external_key || !propertyKeys.has(record.property_external_key)) {
      pushError(errors, "units", row, "property_external_key", "property_external_key must match a property in this file");
    }
    if (!record.unit_number || rent === null || !currencyCode || !useClass) {
      pushError(errors, "units", row, "row", "unit_number, monthly_rent_amount, currency_code (USD or CDF), and use_class are required");
      return;
    }
    units.push({
      row,
      externalKey,
      propertyExternalKey: record.property_external_key,
      unitNumber: record.unit_number,
      monthlyRentAmount: rent,
      depositAmount: money(record.deposit_amount ?? "") ?? 0,
      currencyCode,
      bedroomCount: record.bedroom_count ? Number(record.bedroom_count) : null,
      bathroomCount: record.bathroom_count ? Number(record.bathroom_count) : null,
      sizeSqm: record.size_sqm ? Number(record.size_sqm) : null,
      useClass
    });
  });

  const emails = new Set<string>();
  csvRecords(input.tenantsCsv ?? "").forEach((record, index) => {
    const row = index + 2;
    const externalKey = record.external_key ?? "";
    if (!requireKey(errors, seen, "tenants", row, externalKey)) return;
    if (!record.full_name) {
      pushError(errors, "tenants", row, "full_name", "full_name is required");
      return;
    }
    const email = record.email?.trim().toLowerCase() || null;
    if (email) {
      if (emails.has(email)) {
        pushError(errors, "tenants", row, "email", "duplicate email in file");
        return;
      }
      emails.add(email);
    }
    tenants.push({
      row,
      externalKey,
      fullName: record.full_name,
      email,
      phone: record.phone?.trim() || null
    });
  });

  const unitKeys = new Set(units.map((row) => row.externalKey));
  const tenantKeys = new Set(tenants.map((row) => row.externalKey));
  const leasePeriods = new Set<string>();

  csvRecords(input.leasesCsv ?? "").forEach((record, index) => {
    const row = index + 2;
    const externalKey = record.external_key ?? "";
    if (!requireKey(errors, seen, "leases", row, externalKey)) return;
    const rent = money(record.monthly_rent_amount ?? "");
    const currencyCode = currency(record.currency_code ?? "");
    const dueDay = Number(record.due_day_of_month ?? "");
    if (!unitKeys.has(record.unit_external_key ?? "") || !tenantKeys.has(record.tenant_external_key ?? "")) {
      pushError(errors, "leases", row, "external_key", "unit_external_key and tenant_external_key must match rows in this file");
    }
    if (!ISO_DATE.test(record.start_date ?? "") || rent === null || !currencyCode || !Number.isInteger(dueDay) || dueDay < 1 || dueDay > 28) {
      pushError(errors, "leases", row, "row", "start_date, monthly_rent_amount, currency_code, and due_day_of_month (1-28) are required");
      return;
    }
    leases.push({
      row,
      externalKey,
      unitExternalKey: record.unit_external_key,
      tenantExternalKey: record.tenant_external_key,
      startDate: record.start_date,
      endDate: record.end_date && ISO_DATE.test(record.end_date) ? record.end_date : null,
      monthlyRentAmount: rent,
      currencyCode,
      dueDayOfMonth: dueDay,
      depositAmount: money(record.deposit_amount ?? "") ?? 0
    });
  });

  const leaseKeys = new Set(leases.map((row) => row.externalKey));

  csvRecords(input.openingBalancesCsv ?? "").forEach((record, index) => {
    const row = index + 2;
    const externalKey = record.external_key ?? "";
    if (!requireKey(errors, seen, "opening_balances", row, externalKey)) return;
    const amount = money(record.amount ?? "");
    const currencyCode = currency(record.currency_code ?? "");
    const kind = record.kind === "receivable" || record.kind === "deposit_liability" ? record.kind : null;
    if (!leaseKeys.has(record.lease_external_key ?? "") || amount === null || !currencyCode || !kind) {
      pushError(errors, "opening_balances", row, "row", "lease_external_key, kind, amount, and currency_code (USD or CDF) are required");
      return;
    }
    if (!ISO_DATE.test(record.issue_date ?? "") || !ISO_DATE.test(record.due_date ?? "")) {
      pushError(errors, "opening_balances", row, "date", "issue_date and due_date must be YYYY-MM-DD");
      return;
    }
    if (kind === "receivable" && !PERIOD.test(record.period ?? "")) {
      pushError(errors, "opening_balances", row, "period", "receivable period must be YYYY-MM");
      return;
    }
    if (kind === "receivable") {
      const periodKey = `${record.lease_external_key}:${record.period}`;
      if (leasePeriods.has(periodKey)) {
        pushError(errors, "opening_balances", row, "period", "only one receivable per lease and period");
        return;
      }
      leasePeriods.add(periodKey);
    }
    openingBalances.push({
      row,
      externalKey,
      leaseExternalKey: record.lease_external_key,
      kind,
      amount,
      currencyCode,
      period: kind === "receivable" ? record.period : null,
      issueDate: record.issue_date,
      dueDate: record.due_date
    });
  });

  const hasRows = properties.length + units.length + tenants.length + leases.length + openingBalances.length > 0;
  if (!hasRows && errors.length === 0) {
    pushError(errors, "batch", 0, "csv", "at least one CSV section is required");
  }

  return { properties, units, tenants, leases, openingBalances, errors };
}

export class ImportRejected extends Error {
  constructor(readonly errors: ImportRowError[]) {
    super("IMPORT_REJECTED");
  }
}

export interface ImportWriter {
  findCommittedBatch(organizationId: string, idempotencyKey: string): Promise<MigrationReport | null>;
  reserveKey(organizationId: string, entityKind: string, externalKey: string, internalId: string): Promise<void>;
  createProperty(row: PropertyImportRow, id: string): Promise<void>;
  createUnit(row: UnitImportRow, id: string, propertyId: string): Promise<void>;
  createTenant(row: TenantImportRow, id: string): Promise<void>;
  findTenantEmail(organizationId: string, email: string): Promise<boolean>;
  createLease(row: LeaseImportRow, id: string, unitId: string, tenantId: string): Promise<void>;
  issueReceivable(row: OpeningBalanceImportRow, leaseId: string, tenantId: string): Promise<string>;
  postDepositLiability(row: OpeningBalanceImportRow, leaseId: string, tenantId: string, paymentId: string): Promise<void>;
  saveBatch(organizationId: string, idempotencyKey: string, report: MigrationReport, userId: string | null): Promise<void>;
}

export async function commitMigration(input: {
  organizationId: string;
  userId: string | null;
  request: MigrationRequest;
  createId: (prefix: string) => string;
  writer: ImportWriter;
}): Promise<MigrationReport> {
  const parsed = parseMigrationCsv(input.request);
  if (parsed.errors.length > 0) {
    throw new ImportRejected(parsed.errors);
  }

  const existing = await input.writer.findCommittedBatch(input.organizationId, input.request.idempotencyKey.trim());
  if (existing) {
    return { ...existing, replayed: true };
  }

  const propertyIds = new Map<string, string>();
  const unitIds = new Map<string, string>();
  const tenantIds = new Map<string, string>();
  const leaseIds = new Map<string, string>();
  const leaseTenants = new Map<string, string>();

  for (const row of parsed.properties) {
    const id = input.createId("prp");
    await input.writer.reserveKey(input.organizationId, "property", row.externalKey, id);
    await input.writer.createProperty(row, id);
    propertyIds.set(row.externalKey, id);
  }

  for (const row of parsed.units) {
    const propertyId = propertyIds.get(row.propertyExternalKey);
    if (!propertyId) {
      throw new ImportRejected([{ sheet: "units", row: row.row, field: "property_external_key", message: "property was not created" }]);
    }
    const id = input.createId("unt");
    await input.writer.reserveKey(input.organizationId, "unit", row.externalKey, id);
    await input.writer.createUnit(row, id, propertyId);
    unitIds.set(row.externalKey, id);
  }

  for (const row of parsed.tenants) {
    if (row.email && await input.writer.findTenantEmail(input.organizationId, row.email)) {
      throw new ImportRejected([{ sheet: "tenants", row: row.row, field: "email", message: "email already exists in this organization" }]);
    }
    const id = input.createId("tnt");
    await input.writer.reserveKey(input.organizationId, "tenant", row.externalKey, id);
    await input.writer.createTenant(row, id);
    tenantIds.set(row.externalKey, id);
  }

  for (const row of parsed.leases) {
    const unitId = unitIds.get(row.unitExternalKey);
    const tenantId = tenantIds.get(row.tenantExternalKey);
    if (!unitId || !tenantId) {
      throw new ImportRejected([{ sheet: "leases", row: row.row, field: "external_key", message: "unit or tenant was not created" }]);
    }
    const id = input.createId("lse");
    await input.writer.reserveKey(input.organizationId, "lease", row.externalKey, id);
    await input.writer.createLease(row, id, unitId, tenantId);
    leaseIds.set(row.externalKey, id);
    leaseTenants.set(row.externalKey, tenantId);
  }

  let receivables = 0;
  let deposits = 0;
  for (const row of parsed.openingBalances) {
    const leaseId = leaseIds.get(row.leaseExternalKey);
    const tenantId = leaseTenants.get(row.leaseExternalKey);
    if (!leaseId || !tenantId) {
      throw new ImportRejected([{ sheet: "opening_balances", row: row.row, field: "lease_external_key", message: "lease was not created" }]);
    }
    if (row.kind === "receivable") {
      const invoiceId = await input.writer.issueReceivable(row, leaseId, tenantId);
      await input.writer.reserveKey(input.organizationId, "opening_balance", row.externalKey, invoiceId);
      receivables += 1;
    } else {
      const internalId = input.createId("pay");
      await input.writer.reserveKey(input.organizationId, "opening_balance", row.externalKey, internalId);
      await input.writer.postDepositLiability(row, leaseId, tenantId, internalId);
      deposits += 1;
    }
  }

  const report: MigrationReport = {
    replayed: false,
    properties: parsed.properties.length,
    units: parsed.units.length,
    tenants: parsed.tenants.length,
    leases: parsed.leases.length,
    receivables,
    deposits,
    errors: []
  };
  await input.writer.saveBatch(input.organizationId, input.request.idempotencyKey.trim(), report, input.userId);
  return report;
}
