import { type PoolClient, type QueryResultRow } from "pg";
import { getSharedPool } from "../pg-pool";
import type { ApiResult } from "@hhousing/api-contracts";
import type {
  Organization,
  OrganizationKind,
  Owner,
  OwnerType,
  Property,
  Unit
} from "@hhousing/domain";
import type { PropertyManagementContext } from "@hhousing/domain";
import { readDatabaseEnv, type DatabaseEnvSource } from "../database/database-env";
import type {
  CreateOwnerRecordInput,
  CreateOrganizationRecordInput,
  CreatePropertyRecordInput,
  CreatePropertyWithUnitsRecordInput,
  CreateUnitRecordInput,
  ListPropertiesWithUnitsFilter,
  UpdateOrganizationRecordInput,
  UpdateOrganizationPlatformExperienceRecordInput,
  UpdateOwnerRecordInput,
  UpdatePropertyRecordInput,
  UpdateUnitRecordInput,
  OrganizationPropertyUnitRepository,
  PropertyWithUnitsRecord
} from "./organization-property-unit-record.types";

interface OrganizationRow extends QueryResultRow {
  id: string;
  name: string;
  logo_url: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  contact_whatsapp: string | null;
  website_url: string | null;
  address: string | null;
  email_signature: string | null;
  status: "active" | "suspended";
  created_at: Date | string;
  registration_number: string | null;
  vat_number: string | null;
  capital: string | null;
  country: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  platform_experience: "entreprise" | "individual";
  brand_id?: string | null;
  reseller_id?: string | null;
  org_kind?: string | null;
  reporting_currency?: string | null;
  principal_user_id?: string | null;
  verification_status?: string | null;
}

interface PropertyRow extends QueryResultRow {
  id: string;
  organization_id: string;
  organization_name: string | null;
  name: string;
  address: string;
  city: string;
  country_code: string;
  management_context: PropertyManagementContext;
  property_type: "single_unit" | "multi_unit";
  use_class?: "residential" | "mixed_use" | null;
  upper_floor_count?: number | null;
  year_built: number | null;
  photo_urls: string[];
  client_id: string | null;
  client_name: string | null;
  status: "active" | "archived";
  created_at: Date | string;
}

interface OwnerRow extends QueryResultRow {
  id: string;
  organization_id: string;
  name: string;
  full_name: string;
  owner_type?: OwnerType;
  user_id?: string | null;
  address: string | null;
  is_company: boolean;
  company_name: string | null;
  country: string | null;
  city: string | null;
  state: string | null;
  phone_number: string | null;
  profile_picture_url: string | null;
  created_at: Date | string;
}

interface UnitRow extends QueryResultRow {
  id: string;
  organization_id: string;
  property_id: string;
  unit_number: string;
  use_class?: "residential" | "retail" | null;
  monthly_rent_amount: string | number;
  deposit_amount: string | number;
  currency_code: string;
  floor_number?: number | null;
  bedroom_count: number | null;
  bathroom_count: string | number | null;
  size_sqm: string | number | null;
  amenities: string[];
  features: string[];
  status: "vacant" | "occupied" | "inactive";
  created_at: Date | string;
}

interface PropertyWithUnitRow extends QueryResultRow {
  property_id: string;
  property_organization_id: string;
  property_organization_name: string | null;
  property_name: string;
  property_address: string;
  property_city: string;
  property_country_code: string;
  property_management_context: PropertyManagementContext;
  property_type: "single_unit" | "multi_unit";
  property_use_class?: "residential" | "mixed_use" | null;
  upper_floor_count: number | null;
  floor_number: number | null;
  property_year_built: number | null;
  property_photo_urls: string[];
  property_client_id: string | null;
  property_client_name: string | null;
  property_status: "active" | "archived";
  property_created_at: Date | string;
  unit_id: string | null;
  unit_organization_id: string | null;
  unit_property_id: string | null;
  unit_number: string | null;
  unit_use_class?: "residential" | "retail" | null;
  unit_monthly_rent_amount: string | number | null;
  unit_deposit_amount: string | number | null;
  unit_currency_code: string | null;
  unit_bedroom_count: number | null;
  unit_bathroom_count: string | number | null;
  unit_size_sqm: string | number | null;
  unit_amenities: string[] | null;
  unit_features: string[] | null;
  unit_status: "vacant" | "occupied" | "inactive" | null;
  unit_created_at: Date | string | null;
}

export interface DatabaseQueryable {
  query<Row extends QueryResultRow>(
    text: string,
    values?: readonly unknown[]
  ): Promise<{ rows: Row[]; rowCount?: number | null }>;
}

interface TransactionCapableClient extends DatabaseQueryable {
  connect?: () => Promise<PoolClient>;
}

let propertyStorageSchemaPromise: Promise<PropertyStorageSchema> | null = null;

interface PropertyStorageSchema {
  relationIdColumn: "client_id" | "owner_id";
  relationNameColumn: "client_name" | "owner_name";
  ownersTable: "owner_clients" | "owners";
  hasFloors: boolean;
  hasPropertyUseClass: boolean;
  hasUnitUseClass: boolean;
  ownerProfileColumns: {
    fullName: boolean;
    address: boolean;
    isCompany: boolean;
    companyName: boolean;
    country: boolean;
    city: boolean;
    state: boolean;
    phoneNumber: boolean;
    profilePictureUrl: boolean;
  };
}

async function getPropertyStorageSchema(client: DatabaseQueryable): Promise<PropertyStorageSchema> {
  if (!propertyStorageSchemaPromise) {
    const loading = (async (): Promise<PropertyStorageSchema> => {
      // Single round-trip / single pool checkout — never Promise.all(pool.query×3),
      // which exhausts the shared pool under dashboard fan-out.
      const result = await client.query<{ source: string; name: string }>(
        `select 'property_col' as source, column_name as name
         from information_schema.columns
         where table_schema = current_schema()
           and table_name = 'properties'
           and column_name in ('client_id', 'client_name', 'owner_id', 'owner_name', 'use_class', 'upper_floor_count')
         union all
         select 'unit_col' as source, column_name as name
         from information_schema.columns
         where table_schema = current_schema()
           and table_name = 'units'
           and column_name in ('use_class', 'floor_number')
         union all
         select 'owner_table' as source, table_name as name
         from information_schema.tables
         where table_schema = current_schema()
           and table_name in ('owner_clients', 'owners')
         union all
         select 'owner_col' as source, column_name as name
         from information_schema.columns
         where table_schema = current_schema()
           and table_name = 'owners'
           and column_name in (
             'full_name', 'address', 'is_company', 'company_name', 'country',
             'city', 'state', 'phone_number', 'profile_picture_url'
           )`
      );

      const columnNames = new Set(
        result.rows.filter((row) => row.source === "property_col").map((row) => row.name)
      );
      const tableNames = new Set(
        result.rows.filter((row) => row.source === "owner_table").map((row) => row.name)
      );
      const ownerColumnNames = new Set(
        result.rows.filter((row) => row.source === "owner_col").map((row) => row.name)
      );

      return {
        relationIdColumn: columnNames.has("owner_id") ? "owner_id" : "client_id",
        relationNameColumn: columnNames.has("owner_name") ? "owner_name" : "client_name",
        ownersTable: tableNames.has("owners") ? "owners" : "owner_clients",
        hasFloors: columnNames.has("upper_floor_count") && result.rows.some(row => row.source === "unit_col" && row.name === "floor_number"),
        hasPropertyUseClass: columnNames.has("use_class"),
        hasUnitUseClass: result.rows.some((row) => row.source === "unit_col" && row.name === "use_class"),
        ownerProfileColumns: {
          fullName: ownerColumnNames.has("full_name"),
          address: ownerColumnNames.has("address"),
          isCompany: ownerColumnNames.has("is_company"),
          companyName: ownerColumnNames.has("company_name"),
          country: ownerColumnNames.has("country"),
          city: ownerColumnNames.has("city"),
          state: ownerColumnNames.has("state"),
          phoneNumber: ownerColumnNames.has("phone_number"),
          profilePictureUrl: ownerColumnNames.has("profile_picture_url")
        }
      };
    })();

    propertyStorageSchemaPromise = loading.catch((error: unknown) => {
      // Allow retry on the next request — do not cache a rejected promise forever.
      propertyStorageSchemaPromise = null;
      throw error;
    });
  }

  return propertyStorageSchemaPromise;
}

function relationIdAlias(schema: PropertyStorageSchema, tableAlias = "p"): string {
  return `${tableAlias}.${schema.relationIdColumn} as client_id`;
}

function relationNameAlias(schema: PropertyStorageSchema, tableAlias = "p"): string {
  return `${tableAlias}.${schema.relationNameColumn} as client_name`;
}

function ownerRelationIdAlias(schema: PropertyStorageSchema, tableAlias = "p"): string {
  return `${tableAlias}.${schema.relationIdColumn} as property_client_id`;
}

function ownerRelationNameAlias(schema: PropertyStorageSchema, tableAlias = "p"): string {
  return `${tableAlias}.${schema.relationNameColumn} as property_client_name`;
}

function ownerSelectList(schema: PropertyStorageSchema, tableAlias?: string): string {
  const prefix = tableAlias ? `${tableAlias}.` : "";

  return [
    `${prefix}id`,
    `${prefix}organization_id`,
    `${prefix}name`,
    schema.ownersTable === "owners" ? `${prefix}owner_type` : `'client'::text as owner_type`,
    schema.ownersTable === "owners" ? `${prefix}user_id` : `null::text as user_id`,
    schema.ownerProfileColumns.fullName ? `${prefix}full_name` : `${prefix}name as full_name`,
    schema.ownerProfileColumns.address ? `${prefix}address` : `null::text as address`,
    schema.ownerProfileColumns.isCompany ? `${prefix}is_company` : `false as is_company`,
    schema.ownerProfileColumns.companyName ? `${prefix}company_name` : `null::text as company_name`,
    schema.ownerProfileColumns.country ? `${prefix}country` : `null::text as country`,
    schema.ownerProfileColumns.city ? `${prefix}city` : `null::text as city`,
    schema.ownerProfileColumns.state ? `${prefix}state` : `null::text as state`,
    schema.ownerProfileColumns.phoneNumber ? `${prefix}phone_number` : `null::text as phone_number`,
    schema.ownerProfileColumns.profilePictureUrl ? `${prefix}profile_picture_url` : `null::text as profile_picture_url`,
    `${prefix}created_at`
  ].join(", ");
}

function createOrganizationOwner(organization: Organization): Owner {
  return {
    id: getOrganizationOwnerId(organization.id),
    organizationId: organization.id,
    name: organization.name,
    fullName: organization.name,
    ownerType: "organization",
    userId: null,
    address: organization.address,
    isCompany: true,
    companyName: organization.name,
    country: null,
    city: null,
    state: null,
    phoneNumber: organization.contactPhone ?? organization.contactWhatsapp,
    profilePictureUrl: organization.logoUrl,
    createdAtIso: organization.createdAtIso
  };
}

function getOrganizationOwnerId(organizationId: string): string {
  return `own_org_${organizationId}`;
}

function mapManagementContextToOwnerType(value: PropertyManagementContext): OwnerType {
  return value === "owned" ? "organization" : "client";
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

function toNumber(value: string | number): number {
  return typeof value === "number" ? value : Number(value);
}

function mapOrganization(row: OrganizationRow): Organization {
  return {
    id: row.id,
    name: row.name,
    platformExperience: row.platform_experience ?? "entreprise",
    logoUrl: row.logo_url,
    contactEmail: row.contact_email,
    contactPhone: row.contact_phone,
    contactWhatsapp: row.contact_whatsapp,
    websiteUrl: row.website_url,
    address: row.address,
    emailSignature: row.email_signature,
    status: row.status,
    createdAtIso: toIso(row.created_at),
    registrationNumber: row.registration_number,
    vatNumber: row.vat_number,
    capital: row.capital,
    country: row.country,
    city: row.city,
    state: row.state,
    zipCode: row.zip_code,
    brandId: row.brand_id ?? undefined,
    resellerId: row.reseller_id ?? null,
    orgKind: (row.org_kind as OrganizationKind | null) ?? "customer",
    reportingCurrency: row.reporting_currency?.trim() || "USD",
    principalUserId: row.principal_user_id ?? null,
    verificationStatus: row.verification_status === "verified" ? "verified" : "unverified"
  };
}

const ORGANIZATION_SELECT = `id, name, logo_url, contact_email, contact_phone, contact_whatsapp, website_url, address, email_signature, status, created_at, registration_number, vat_number, capital, country, city, state, zip_code, platform_experience, brand_id, reseller_id, org_kind, reporting_currency, principal_user_id, verification_status`;

function propertyUseClassSelect(schema: PropertyStorageSchema, qualified = "use_class"): string {
  return schema.hasPropertyUseClass ? qualified : "'residential'::text as use_class";
}

function unitUseClassSelect(schema: PropertyStorageSchema, qualified = "use_class"): string {
  return schema.hasUnitUseClass ? qualified : "'residential'::text as use_class";
}

function assertPropertyUseClassWritable(schema: PropertyStorageSchema, useClass: "residential" | "mixed_use"): void {
  if (!schema.hasPropertyUseClass && useClass !== "residential") {
    throw new Error("USE_CLASS_SCHEMA_NOT_READY");
  }
}

function assertUnitUseClassWritable(schema: PropertyStorageSchema, useClass: "residential" | "retail"): void {
  if (!schema.hasUnitUseClass && useClass !== "residential") {
    throw new Error("USE_CLASS_SCHEMA_NOT_READY");
  }
}

function mapProperty(row: PropertyRow): Property {
  const ownerType = mapManagementContextToOwnerType(row.management_context);
  const ownerId = ownerType === "organization" ? getOrganizationOwnerId(row.organization_id) : (row.client_id ?? getOrganizationOwnerId(row.organization_id));
  const ownerName = ownerType === "organization" ? (row.organization_name ?? "") : (row.client_name ?? "Owner client");
  const clientId = ownerType === "client" ? row.client_id : null;
  const clientName = ownerType === "client" ? row.client_name : null;

  return {
    id: row.id,
    organizationId: row.organization_id,
    name: row.name,
    address: row.address,
    city: row.city,
    countryCode: row.country_code,
    managementContext: row.management_context,
    propertyType: row.property_type,
    useClass: row.use_class === "mixed_use" ? "mixed_use" : "residential",
    upperFloorCount: row.upper_floor_count ?? null,
    yearBuilt: row.year_built,
    photoUrls: row.photo_urls,
    ownerId,
    ownerName,
    ownerType,
    clientId,
    clientName,
    status: row.status,
    createdAtIso: toIso(row.created_at)
  };
}

function mapOwner(row: OwnerRow): Owner {
  return {
    id: row.id,
    organizationId: row.organization_id,
    name: row.name,
    fullName: row.full_name,
    ownerType: row.owner_type ?? "client",
    userId: row.user_id ?? null,
    address: row.address,
    isCompany: row.is_company,
    companyName: row.company_name,
    country: row.country,
    city: row.city,
    state: row.state,
    phoneNumber: row.phone_number,
    profilePictureUrl: row.profile_picture_url,
    createdAtIso: toIso(row.created_at)
  };
}

function mapUnit(row: UnitRow): Unit {
  return {
    id: row.id,
    organizationId: row.organization_id,
    propertyId: row.property_id,
    unitNumber: row.unit_number,
    useClass: row.use_class === "retail" ? "retail" : "residential",
    monthlyRentAmount: toNumber(row.monthly_rent_amount),
    depositAmount: toNumber(row.deposit_amount),
    currencyCode: row.currency_code,
    floorNumber: row.floor_number ?? null,
    bedroomCount: row.bedroom_count,
    bathroomCount: row.bathroom_count === null ? null : toNumber(row.bathroom_count),
    sizeSqm: row.size_sqm === null ? null : toNumber(row.size_sqm),
    amenities: row.amenities,
    features: row.features,
    status: row.status,
    createdAtIso: toIso(row.created_at)
  };
}

async function withTransaction<T>(
  databaseClient: TransactionCapableClient,
  operation: (queryable: DatabaseQueryable) => Promise<T>
): Promise<T> {
  const release = (databaseClient as { release?: unknown }).release;
  if (typeof databaseClient.connect !== "function" || typeof release === "function") {
    return operation(databaseClient);
  }

  const connection = await databaseClient.connect();

  try {
    await connection.query("begin");
    const result = await operation(connection);
    await connection.query("commit");
    return result;
  } catch (error) {
    await connection.query("rollback");
    throw error;
  } finally {
    connection.release();
  }
}


export function createPostgresOrganizationPropertyUnitRepository(
  client: DatabaseQueryable
): OrganizationPropertyUnitRepository {
  const transactionCapableClient = client as TransactionCapableClient;

  return {
    async createOrganization(input: CreateOrganizationRecordInput): Promise<Organization> {
      const checkResult = await client.query<{ count: string }>(
        `select count(*) as count from organizations where lower(name) = lower($1)`,
        [input.name]
      );
      if (parseInt(checkResult.rows[0].count, 10) > 0) {
        throw new Error("ORGANIZATION_ALREADY_EXISTS");
      }

      const transactional = client as DatabaseQueryable & {
        connect?: () => Promise<{ query: DatabaseQueryable["query"]; release: () => void }>;
      };
      const tx = typeof transactional.connect === "function"
        ? await transactional.connect()
        : client;

      try {
        if (tx !== client) {
          await tx.query("begin");
        }
        const result = await tx.query<OrganizationRow>(
          `insert into organizations (id, name, principal_user_id)
           values ($1, $2, $3)
           returning ${ORGANIZATION_SELECT}`,
          [input.id, input.name, input.principalUserId]
        );
        await tx.query(
          `insert into organization_memberships (
             id, organization_id, user_id, role, status, can_own_properties
           ) values ($1, $2, $3, 'operator', 'active', true)`,
          [input.membershipId, input.id, input.principalUserId]
        );
        if (tx !== client) {
          await tx.query("commit");
        }
        return mapOrganization(result.rows[0]);
      } catch (error) {
        if (tx !== client) {
          await tx.query("rollback");
        }
        throw error;
      } finally {
        if (tx !== client && "release" in tx && typeof tx.release === "function") {
          tx.release();
        }
      }
    },
    async getOrganizationById(organizationId: string): Promise<Organization | null> {
      const result = await client.query<OrganizationRow>(
        `select ${ORGANIZATION_SELECT}
         from organizations
         where id = $1`,
        [organizationId]
      );

      return result.rows[0] ? mapOrganization(result.rows[0]) : null;
    },
    async getOrganizationByName(name: string): Promise<Organization | null> {
      const result = await client.query<OrganizationRow>(
        `select ${ORGANIZATION_SELECT}
         from organizations
         where lower(name) = lower($1)`,
        [name]
      );

      return result.rows[0] ? mapOrganization(result.rows[0]) : null;
    },
    async updateOrganization(input: UpdateOrganizationRecordInput): Promise<Organization | null> {
      const checkResult = await client.query<{ count: string }>(
        `select count(*) as count from organizations where lower(name) = lower($1) and id <> $2`,
        [input.name, input.id]
      );
      if (parseInt(checkResult.rows[0].count, 10) > 0) {
        throw new Error("ORGANIZATION_ALREADY_EXISTS");
      }

      const result = await client.query<OrganizationRow>(
        `update organizations
         set name = $2,
             logo_url = $3,
             contact_email = $4,
             contact_phone = $5,
             contact_whatsapp = $6,
             website_url = $7,
             address = $8,
             email_signature = $9,
             registration_number = $10,
             vat_number = $11,
             capital = $12,
             country = $13,
             city = $14,
             state = $15,
             zip_code = $16
         where id = $1
         returning ${ORGANIZATION_SELECT}`,
        [
          input.id,
          input.name,
          input.logoUrl,
          input.contactEmail,
          input.contactPhone,
          input.contactWhatsapp,
          input.websiteUrl,
          input.address,
          input.emailSignature,
          input.registrationNumber,
          input.vatNumber,
          input.capital,
          input.country,
          input.city,
          input.state,
          input.zipCode
        ]
      );

      return result.rows[0] ? mapOrganization(result.rows[0]) : null;
    },
    async updateOrganizationPlatformExperience(
      input: UpdateOrganizationPlatformExperienceRecordInput
    ): Promise<Organization | null> {
      const result = await client.query<OrganizationRow>(
        `update organizations
         set platform_experience = $2
         where id = $1
         returning ${ORGANIZATION_SELECT}`,
        [input.id, input.platformExperience]
      );

      return result.rows[0] ? mapOrganization(result.rows[0]) : null;
    },
    async transferOrganizationPrincipal(
      organizationId: string,
      nextPrincipalUserId: string
    ): Promise<Organization | null> {
      const membership = await client.query<{ id: string }>(
        `select id
         from organization_memberships
         where organization_id = $1
           and user_id = $2
           and role = 'operator'
           and status = 'active'
         limit 1`,
        [organizationId, nextPrincipalUserId]
      );
      if (!membership.rows[0]) {
        throw new Error("ORGANIZATION_PRINCIPAL_MEMBERSHIP_INVALID");
      }

      const organization = await client.query<{ org_kind: string | null }>(
        `select org_kind from organizations where id = $1 limit 1`,
        [organizationId]
      );
      if (
        organization.rows[0]?.org_kind === "platform_operating"
        || organization.rows[0]?.org_kind === "reseller_operating"
      ) {
        throw new Error("OFFICIAL_ORGANIZATION_PRINCIPAL_TRANSFER_DENIED");
      }

      const result = await client.query<OrganizationRow>(
        `update organizations
         set principal_user_id = $2
         where id = $1
         returning ${ORGANIZATION_SELECT}`,
        [organizationId, nextPrincipalUserId]
      );
      return result.rows[0] ? mapOrganization(result.rows[0]) : null;
    },
    async createOwner(input: CreateOwnerRecordInput): Promise<Owner> {
      const schema = await getPropertyStorageSchema(client);
      const values: Array<string | boolean | null> = [input.id, input.organizationId, input.name];
      const columns = ["id", "organization_id", "name"];

      if (schema.ownersTable === "owners") {
        columns.push("owner_type", "user_id");
        values.push(input.ownerType, input.userId);

        if (schema.ownerProfileColumns.fullName) {
          columns.push("full_name");
          values.push(input.fullName);
        }

        if (schema.ownerProfileColumns.address) {
          columns.push("address");
          values.push(input.address);
        }

        if (schema.ownerProfileColumns.isCompany) {
          columns.push("is_company");
          values.push(input.isCompany);
        }

        if (schema.ownerProfileColumns.companyName) {
          columns.push("company_name");
          values.push(input.companyName);
        }

        if (schema.ownerProfileColumns.country) {
          columns.push("country");
          values.push(input.country);
        }

        if (schema.ownerProfileColumns.city) {
          columns.push("city");
          values.push(input.city);
        }

        if (schema.ownerProfileColumns.state) {
          columns.push("state");
          values.push(input.state);
        }

        if (schema.ownerProfileColumns.phoneNumber) {
          columns.push("phone_number");
          values.push(input.phoneNumber);
        }

        if (schema.ownerProfileColumns.profilePictureUrl) {
          columns.push("profile_picture_url");
          values.push(input.profilePictureUrl);
        }
      }

      const result = await client.query<OwnerRow>(
        `insert into ${schema.ownersTable} (${columns.join(", ")})
         values (${columns.map((_, index) => `$${index + 1}`).join(", ")})
         returning ${ownerSelectList(schema)}`,
        values
      );

      return mapOwner(result.rows[0]);
    },
    async createOwnerClient(input: CreateOwnerRecordInput): Promise<Owner> {
      return this.createOwner(input);
    },
    async updateOwner(input: UpdateOwnerRecordInput): Promise<Owner | null> {
      const schema = await getPropertyStorageSchema(client);

      if (schema.ownersTable === "owners") {
        const updates: string[] = ["name = $1"];
        const values: Array<string | boolean | null> = [input.name];

        if (schema.ownerProfileColumns.fullName) {
          updates.push(`full_name = $${values.length + 1}`);
          values.push(input.fullName);
        }

        if (schema.ownerProfileColumns.address) {
          updates.push(`address = $${values.length + 1}`);
          values.push(input.address);
        }

        if (schema.ownerProfileColumns.isCompany) {
          updates.push(`is_company = $${values.length + 1}`);
          values.push(input.isCompany);
        }

        if (schema.ownerProfileColumns.companyName) {
          updates.push(`company_name = $${values.length + 1}`);
          values.push(input.companyName);
        }

        if (schema.ownerProfileColumns.country) {
          updates.push(`country = $${values.length + 1}`);
          values.push(input.country);
        }

        if (schema.ownerProfileColumns.city) {
          updates.push(`city = $${values.length + 1}`);
          values.push(input.city);
        }

        if (schema.ownerProfileColumns.state) {
          updates.push(`state = $${values.length + 1}`);
          values.push(input.state);
        }

        if (schema.ownerProfileColumns.phoneNumber) {
          updates.push(`phone_number = $${values.length + 1}`);
          values.push(input.phoneNumber);
        }

        if (schema.ownerProfileColumns.profilePictureUrl) {
          updates.push(`profile_picture_url = $${values.length + 1}`);
          values.push(input.profilePictureUrl);
        }

        values.push(input.id, input.organizationId);

        const result = await client.query<OwnerRow>(
          `update owners
           set ${updates.join(", ")}
           where id = $${values.length - 1} and organization_id = $${values.length} and owner_type = 'client'
           returning ${ownerSelectList(schema)}`,
          values
        );

        return result.rows[0] ? mapOwner(result.rows[0]) : null;
      }

      const result = await client.query<OwnerRow>(
        `update owner_clients
         set name = $1
         where id = $2 and organization_id = $3
         returning ${ownerSelectList(schema)}`,
        [input.name, input.id, input.organizationId]
      );

      return result.rows[0] ? mapOwner(result.rows[0]) : null;
    },
    async createProperty(input: CreatePropertyRecordInput): Promise<Property> {
      const schema = await getPropertyStorageSchema(client);
      const useClass = input.useClass ?? "residential";
      assertPropertyUseClassWritable(schema, useClass);
      if (!schema.hasFloors && input.upperFloorCount != null) throw new Error("FLOOR_SCHEMA_NOT_READY");
      const result = await client.query<PropertyRow>(
        `insert into properties (
          id,
          organization_id,
          name,
          address,
          city,
          country_code,
          management_context,
          property_type,
          year_built,
          photo_urls,
          ${schema.relationIdColumn},
          ${schema.relationNameColumn}${schema.hasPropertyUseClass ? ",\n          use_class" : ""}${schema.hasFloors ? ", upper_floor_count" : ""}
        ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12${schema.hasPropertyUseClass ? ", $13" : ""}${schema.hasFloors ? schema.hasPropertyUseClass ? ", $14" : ", $13" : ""})
        returning id, organization_id, ${schema.hasFloors ? "upper_floor_count," : ""} (select name from organizations where id = organization_id) as organization_name, name, address, city, country_code, management_context, property_type, ${propertyUseClassSelect(schema)}, year_built, photo_urls, ${relationIdAlias(schema, "properties")}, ${relationNameAlias(schema, "properties")}, status, created_at`,
        [
          input.id,
          input.organizationId,
          input.name,
          input.address,
          input.city,
          input.countryCode,
          input.ownerType === "organization" ? "owned" : "managed",
          input.propertyType,
          input.yearBuilt,
          input.photoUrls,
          input.ownerType === "client" ? input.ownerId : null,
          input.ownerType === "client" ? input.ownerName : null,
          ...(schema.hasPropertyUseClass ? [useClass] : []),
          ...(schema.hasFloors ? [input.upperFloorCount ?? null] : [])
        ]
      );

      return mapProperty(result.rows[0]);
    },
    async createPropertyWithUnits(
      input: CreatePropertyWithUnitsRecordInput
    ): Promise<{ property: Property; units: Unit[] }> {
      return withTransaction(transactionCapableClient, async (queryable) => {
        const schema = await getPropertyStorageSchema(queryable);
        const propertyUseClass = input.property.useClass ?? "residential";
        assertPropertyUseClassWritable(schema, propertyUseClass);
        if (!schema.hasFloors && (input.property.upperFloorCount != null || input.units.some(unit => unit.floorNumber != null))) {
          throw new Error("FLOOR_SCHEMA_NOT_READY");
        }
        const propertyResult = await queryable.query<PropertyRow>(
          `insert into properties (
            id,
            organization_id,
            name,
            address,
            city,
            country_code,
            management_context,
            property_type,
            year_built,
            photo_urls,
            ${schema.relationIdColumn},
            ${schema.relationNameColumn}${schema.hasPropertyUseClass ? ",\n            use_class" : ""}${schema.hasFloors ? ", upper_floor_count" : ""}
          ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12${schema.hasPropertyUseClass ? ", $13" : ""}${schema.hasFloors ? schema.hasPropertyUseClass ? ", $14" : ", $13" : ""})
          returning id, organization_id, ${schema.hasFloors ? "upper_floor_count," : ""} (select name from organizations where id = organization_id) as organization_name, name, address, city, country_code, management_context, property_type, ${propertyUseClassSelect(schema)}, year_built, photo_urls, ${relationIdAlias(schema, "properties")}, ${relationNameAlias(schema, "properties")}, status, created_at`,
          [
            input.property.id,
            input.property.organizationId,
            input.property.name,
            input.property.address,
            input.property.city,
            input.property.countryCode,
            input.property.ownerType === "organization" ? "owned" : "managed",
            input.property.propertyType,
            input.property.yearBuilt,
            input.property.photoUrls,
            input.property.ownerType === "client" ? input.property.ownerId : null,
            input.property.ownerType === "client" ? input.property.ownerName : null,
            ...(schema.hasPropertyUseClass ? [propertyUseClass] : []),
            ...(schema.hasFloors ? [input.property.upperFloorCount ?? null] : [])
          ]
        );

        const property = mapProperty(propertyResult.rows[0]);
        const units: Unit[] = [];

        for (const unitInput of input.units) {
          const unitUseClass = unitInput.useClass ?? "residential";
          assertUnitUseClassWritable(schema, unitUseClass);
          const unitResult = await queryable.query<UnitRow>(
            `insert into units (
              id,
              organization_id,
              property_id,
              unit_number,
              monthly_rent_amount,
              deposit_amount,
              currency_code,
              bedroom_count,
              bathroom_count,
              size_sqm,
              amenities,
              features${schema.hasUnitUseClass ? ",\n              use_class" : ""}${schema.hasFloors ? ", floor_number" : ""}
            ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12${schema.hasUnitUseClass ? ", $13" : ""}${schema.hasFloors ? schema.hasUnitUseClass ? ", $14" : ", $13" : ""})
            returning id, organization_id, ${schema.hasFloors ? "floor_number," : ""} property_id, unit_number, ${unitUseClassSelect(schema)}, monthly_rent_amount, deposit_amount, currency_code, bedroom_count, bathroom_count, size_sqm, amenities, features, status, created_at`,
            [
              unitInput.id,
              unitInput.organizationId,
              unitInput.propertyId,
              unitInput.unitNumber,
              unitInput.monthlyRentAmount,
              unitInput.depositAmount,
              unitInput.currencyCode,
              unitInput.bedroomCount,
              unitInput.bathroomCount,
              unitInput.sizeSqm,
              unitInput.amenities,
              unitInput.features,
              ...(schema.hasUnitUseClass ? [unitUseClass] : []),
              ...(schema.hasFloors ? [unitInput.floorNumber ?? null] : [])
            ]
          );

          units.push(mapUnit(unitResult.rows[0]));
        }

        return { property, units };
      });
    },
    async createUnit(input: CreateUnitRecordInput): Promise<Unit> {
      const schema = await getPropertyStorageSchema(client);
      const useClass = input.useClass ?? "residential";
      assertUnitUseClassWritable(schema, useClass);
      if (!schema.hasFloors && input.floorNumber != null) throw new Error("FLOOR_SCHEMA_NOT_READY");
      const result = await client.query<UnitRow>(
        `insert into units (
          id,
          organization_id,
          property_id,
          unit_number,
          monthly_rent_amount,
          deposit_amount,
          currency_code,
          bedroom_count,
          bathroom_count,
          size_sqm,
          amenities,
          features${schema.hasUnitUseClass ? ",\n          use_class" : ""}${schema.hasFloors ? ", floor_number" : ""}
        ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12${schema.hasUnitUseClass ? ", $13" : ""}${schema.hasFloors ? schema.hasUnitUseClass ? ", $14" : ", $13" : ""})
        returning id, organization_id, ${schema.hasFloors ? "floor_number," : ""} property_id, unit_number, ${unitUseClassSelect(schema)}, monthly_rent_amount, deposit_amount, currency_code, bedroom_count, bathroom_count, size_sqm, amenities, features, status, created_at`,
        [
          input.id,
          input.organizationId,
          input.propertyId,
          input.unitNumber,
          input.monthlyRentAmount,
          input.depositAmount,
          input.currencyCode,
          input.bedroomCount,
          input.bathroomCount,
          input.sizeSqm,
          input.amenities,
          input.features,
          ...(schema.hasUnitUseClass ? [useClass] : []),
          ...(schema.hasFloors ? [input.floorNumber ?? null] : [])
        ]
      );

      return mapUnit(result.rows[0]);
    },
    async updateProperty(input: UpdatePropertyRecordInput): Promise<Property | null> {
      const schema = await getPropertyStorageSchema(client);
      const useClass = input.useClass ?? "residential";
      assertPropertyUseClassWritable(schema, useClass);
      if (!schema.hasFloors && input.upperFloorCount != null) throw new Error("FLOOR_SCHEMA_NOT_READY");
      const floorSet = schema.hasFloors && input.upperFloorCount != null
        ? `, upper_floor_count = ${schema.hasPropertyUseClass ? "$11" : "$10"}` : "";
      const useClassSet = schema.hasPropertyUseClass ? ",\n             use_class = $8" : "";
      const idParam = schema.hasPropertyUseClass ? "$9" : "$8";
      const orgParam = schema.hasPropertyUseClass ? "$10" : "$9";
      const result = await client.query<PropertyRow>(
        `update properties
         set name = $1,
             address = $2,
             city = $3,
             country_code = $4,
             management_context = $5,
             ${schema.relationIdColumn} = $6,
             ${schema.relationNameColumn} = $7${useClassSet}${floorSet}
           where id = ${idParam} and organization_id = ${orgParam}
         returning id, organization_id, (select name from organizations where id = organization_id) as organization_name, name, address, city, country_code, management_context, property_type, ${propertyUseClassSelect(schema)}, ${schema.hasFloors ? "upper_floor_count," : ""} year_built, photo_urls, ${relationIdAlias(schema, "properties")}, ${relationNameAlias(schema, "properties")}, status, created_at`,
        [
          input.name,
          input.address,
          input.city,
          input.countryCode,
          input.ownerType === "organization" ? "owned" : "managed",
          input.ownerType === "client" ? input.ownerId : null,
          input.ownerType === "client" ? input.ownerName : null,
          ...(schema.hasPropertyUseClass ? [useClass] : []),
          input.id,
          input.organizationId,
          ...(floorSet ? [input.upperFloorCount] : [])
        ]
      );

      return result.rows[0] ? mapProperty(result.rows[0]) : null;
    },
    async updateUnit(input: UpdateUnitRecordInput): Promise<Unit | null> {
      return withTransaction(transactionCapableClient, async (queryable) => {
        const schema = await getPropertyStorageSchema(queryable);
        const useClass = input.useClass ?? "residential";
        assertUnitUseClassWritable(schema, useClass);
        if (!schema.hasFloors && input.floorNumber != null) throw new Error("FLOOR_SCHEMA_NOT_READY");
        const floorSet = schema.hasFloors && input.floorNumber !== undefined
          ? `, floor_number = ${schema.hasUnitUseClass ? "$8" : "$7"}` : "";
        const floorValues = floorSet ? [input.floorNumber] : [];
        const result = await queryable.query<UnitRow>(
          schema.hasUnitUseClass
            ? `update units
           set unit_number = $1, monthly_rent_amount = $2, currency_code = $3, status = $4, use_class = $5${floorSet}
           where id = $6 and organization_id = $7
           returning *`
            : `update units
           set unit_number = $1, monthly_rent_amount = $2, currency_code = $3, status = $4${floorSet}
           where id = $5 and organization_id = $6
           returning *`,
          schema.hasUnitUseClass
            ? [input.unitNumber, input.monthlyRentAmount, input.currencyCode, input.status, useClass, input.id, input.organizationId, ...floorValues]
            : [input.unitNumber, input.monthlyRentAmount, input.currencyCode, input.status, input.id, input.organizationId, ...floorValues]
        );

        if (result.rows[0] && input.status === "occupied") {
          await queryable.query(
            `update listings
             set status = 'draft',
                 published_at = null
             where unit_id = $1 and organization_id = $2`,
            [input.id, input.organizationId]
          );
        }

        return result.rows[0] ? mapUnit(result.rows[0]) : null;
      });
    },
    async deleteProperty(propertyId: string, organizationId: string): Promise<boolean> {
      const result = await client.query(
        `delete from properties where id = $1 and organization_id = $2`,
        [propertyId, organizationId]
      );

      return (result.rowCount ?? 0) > 0;
    },
    async deleteUnit(unitId: string, organizationId: string): Promise<boolean> {
      const result = await client.query(
        `delete from units where id = $1 and organization_id = $2`,
        [unitId, organizationId]
      );

      return (result.rowCount ?? 0) > 0;
    },
    async deleteOwner(ownerId: string, organizationId: string): Promise<boolean> {
      const schema = await getPropertyStorageSchema(client);
      const result = await client.query(
        `delete from ${schema.ownersTable} where id = $1 and organization_id = $2`,
        [ownerId, organizationId]
      );

      return (result.rowCount ?? 0) > 0;
    },
    async getOwnerById(ownerId: string, organizationId: string): Promise<Owner | null> {
      if (ownerId === getOrganizationOwnerId(organizationId)) {
        const organization = await this.getOrganizationById(organizationId);
        if (!organization) {
          return null;
        }

        return {
          ...createOrganizationOwner(organization),
          id: getOrganizationOwnerId(organizationId)
        };
      }

      const schema = await getPropertyStorageSchema(client);
      const result = await client.query<OwnerRow>(
        schema.ownersTable === "owners"
           ? `select ${ownerSelectList(schema, "owners")}
             from owners
             where id = $1 and organization_id = $2`
           : `select ${ownerSelectList(schema, "owner_clients")}
             from owner_clients
             where id = $1 and organization_id = $2`,
        [ownerId, organizationId]
      );

      return result.rows[0] ? mapOwner(result.rows[0]) : null;
    },
    async getOwnerClientById(ownerId: string, organizationId: string): Promise<Owner | null> {
      return this.getOwnerById(ownerId, organizationId);
    },
    async getPropertyById(propertyId: string, organizationId: string): Promise<Property | null> {
      const schema = await getPropertyStorageSchema(client);
      const result = await client.query<PropertyRow>(
        `select
           id,
           organization_id,
            (select name from organizations where id = properties.organization_id) as organization_name,
           name,
           address,
           city,
           country_code,
           management_context,
           property_type,
           ${propertyUseClassSelect(schema)},
           ${schema.hasFloors ? "upper_floor_count," : ""} year_built,
           photo_urls,
           ${relationIdAlias(schema, "properties")},
           ${relationNameAlias(schema, "properties")},
           status,
           created_at
         from properties
         where id = $1 and organization_id = $2`,
        [propertyId, organizationId]
      );

      return result.rows[0] ? mapProperty(result.rows[0]) : null;
    },
    async getUnitById(unitId: string, organizationId: string): Promise<Unit | null> {
      const result = await client.query<UnitRow>(
        `select * from units where id = $1 and organization_id = $2`,
        [unitId, organizationId]
      );

      return result.rows[0] ? mapUnit(result.rows[0]) : null;
    },
    async listOwners(organizationId: string): Promise<Owner[]> {
      const schema = await getPropertyStorageSchema(client);
      const [organization, result] = await Promise.all([
        this.getOrganizationById(organizationId),
        client.query<OwnerRow>(
          schema.ownersTable === "owners"
            ? `select ${ownerSelectList(schema, "owners")}
               from owners
              where organization_id = $1 and owner_type = 'client'
               order by name asc, created_at desc`
            : `select ${ownerSelectList(schema, "owner_clients")}
               from owner_clients
               where organization_id = $1
               order by name asc, created_at desc`,
          [organizationId]
        )
      ]);

      const owners = result.rows.map(mapOwner);

      if (!organization) {
        return owners;
      }

      return [
        createOrganizationOwner(organization),
        ...owners
      ];
    },
    async listOwnerClients(organizationId: string): Promise<Owner[]> {
      const owners = await this.listOwners(organizationId);
      return owners.filter((owner) => owner.ownerType === "client");
    },
    async listPropertiesWithUnits(
      organizationId: string,
      filter?: ListPropertiesWithUnitsFilter | PropertyManagementContext
    ): Promise<PropertyWithUnitsRecord[]> {
      const normalizedFilter = typeof filter === "string"
        ? { managementContext: filter }
        : filter;
      const schema = await getPropertyStorageSchema(client);
      const values: unknown[] = [organizationId];
      const clauses = ["p.organization_id = $1"];

      const normalizedOwnerType = normalizedFilter?.ownerType
        ?? (normalizedFilter?.managementContext === "owned" ? "organization" : normalizedFilter?.managementContext === "managed" ? "client" : undefined);

      if (normalizedFilter?.ownerId) {
        if (normalizedFilter.ownerId === getOrganizationOwnerId(organizationId)) {
          clauses.push("p.management_context = 'owned'");
        } else {
          values.push(normalizedFilter.ownerId);
          clauses.push(`p.${schema.relationIdColumn} = $${values.length}`);
        }
      }

      if (normalizedOwnerType) {
        clauses.push(normalizedOwnerType === "organization" ? "p.management_context = 'owned'" : "p.management_context = 'managed'");
      }

      const result = await client.query<PropertyWithUnitRow>(
        `select
           p.id as property_id,
           p.organization_id as property_organization_id,
            o.name as property_organization_name,
           p.name as property_name,
           p.address as property_address,
           p.city as property_city,
           p.country_code as property_country_code,
           p.management_context as property_management_context,
           p.property_type as property_type,
           ${schema.hasPropertyUseClass ? "p.use_class" : "'residential'::text"} as property_use_class,
           ${schema.hasFloors ? "p.upper_floor_count, u.floor_number," : ""}
           p.year_built as property_year_built,
           p.photo_urls as property_photo_urls,
           ${ownerRelationIdAlias(schema)},
           ${ownerRelationNameAlias(schema)},
           p.status as property_status,
           p.created_at as property_created_at,
           u.id as unit_id,
           u.organization_id as unit_organization_id,
           u.property_id as unit_property_id,
           u.unit_number as unit_number,
           ${schema.hasUnitUseClass ? "u.use_class" : "'residential'::text"} as unit_use_class,
           u.monthly_rent_amount as unit_monthly_rent_amount,
           u.deposit_amount as unit_deposit_amount,
           u.currency_code as unit_currency_code,
           u.bedroom_count as unit_bedroom_count,
           u.bathroom_count as unit_bathroom_count,
           u.size_sqm as unit_size_sqm,
           u.amenities as unit_amenities,
           u.features as unit_features,
           u.status as unit_status,
           u.created_at as unit_created_at
         from properties p
         inner join organizations o on o.id = p.organization_id
         left join units u on u.property_id = p.id
         where ${clauses.join(" and ")}
         order by p.created_at desc, u.created_at desc`,
        values
      );

      const grouped = new Map<string, PropertyWithUnitsRecord>();

      for (const row of result.rows) {
        const existing = grouped.get(row.property_id);
        if (existing) {
          if (row.unit_id !== null) {
            existing.units.push({
              id: row.unit_id,
              organizationId: row.unit_organization_id ?? row.property_organization_id,
              propertyId: row.unit_property_id ?? row.property_id,
              floorNumber: row.floor_number ?? null,
              unitNumber: row.unit_number ?? "",
              useClass: row.unit_use_class === "retail" ? "retail" : "residential",
              monthlyRentAmount: toNumber(row.unit_monthly_rent_amount ?? 0),
              depositAmount: toNumber(row.unit_deposit_amount ?? 0),
              currencyCode: row.unit_currency_code ?? "",
              bedroomCount: row.unit_bedroom_count,
              bathroomCount: row.unit_bathroom_count === null ? null : toNumber(row.unit_bathroom_count),
              sizeSqm: row.unit_size_sqm === null ? null : toNumber(row.unit_size_sqm),
              amenities: row.unit_amenities ?? [],
              features: row.unit_features ?? [],
              status: row.unit_status ?? "inactive",
              createdAtIso: toIso(row.unit_created_at ?? row.property_created_at)
            });
          }
          continue;
        }

        const item: PropertyWithUnitsRecord = {
          property: {
            id: row.property_id,
            organizationId: row.property_organization_id,
            name: row.property_name,
            address: row.property_address,
            city: row.property_city,
            countryCode: row.property_country_code,
            managementContext: row.property_management_context,
            propertyType: row.property_type,
            useClass: row.property_use_class === "mixed_use" ? "mixed_use" : "residential",
            upperFloorCount: row.upper_floor_count ?? null,
            yearBuilt: row.property_year_built,
            photoUrls: row.property_photo_urls,
            ownerId: row.property_management_context === "owned"
              ? getOrganizationOwnerId(row.property_organization_id)
              : (row.property_client_id ?? getOrganizationOwnerId(row.property_organization_id)),
            ownerName: row.property_management_context === "owned" ? (row.property_organization_name ?? "") : (row.property_client_name ?? "Owner client"),
            ownerType: row.property_management_context === "owned" ? "organization" : "client",
            clientId: row.property_client_id,
            clientName: row.property_client_name,
            status: row.property_status,
            createdAtIso: toIso(row.property_created_at)
          },
          units: []
        };

        if (row.unit_id !== null) {
          item.units.push({
            id: row.unit_id,
            organizationId: row.unit_organization_id ?? row.property_organization_id,
            propertyId: row.unit_property_id ?? row.property_id,
            floorNumber: row.floor_number ?? null,
              unitNumber: row.unit_number ?? "",
            useClass: row.unit_use_class === "retail" ? "retail" : "residential",
            monthlyRentAmount: toNumber(row.unit_monthly_rent_amount ?? 0),
            depositAmount: toNumber(row.unit_deposit_amount ?? 0),
            currencyCode: row.unit_currency_code ?? "",
            bedroomCount: row.unit_bedroom_count,
            bathroomCount: row.unit_bathroom_count === null ? null : toNumber(row.unit_bathroom_count),
            sizeSqm: row.unit_size_sqm === null ? null : toNumber(row.unit_size_sqm),
            amenities: row.unit_amenities ?? [],
            features: row.unit_features ?? [],
            status: row.unit_status ?? "inactive",
            createdAtIso: toIso(row.unit_created_at ?? row.property_created_at)
          });
        }

        grouped.set(row.property_id, item);
      }

      return [...grouped.values()];
    },

    async listPropertyOptions(organizationId: string): Promise<Array<{ id: string; name: string }>> {
      const result = await client.query<{ id: string; name: string }>(
        `select id, name
         from properties
         where organization_id = $1
         order by name asc`,
        [organizationId]
      );
      return result.rows.map((row) => ({ id: row.id, name: row.name }));
    },

    async listPropertyUnitOptions(
      organizationId: string
    ): Promise<Array<{ propertyId: string; propertyName: string; units: Array<{ id: string; label: string }> }>> {
      const result = await client.query<{
        property_id: string;
        property_name: string;
        unit_id: string | null;
        unit_number: string | null;
      }>(
        `select
           p.id as property_id,
           p.name as property_name,
           u.id as unit_id,
           u.unit_number as unit_number
         from properties p
         left join units u on u.property_id = p.id and u.organization_id = p.organization_id
         where p.organization_id = $1
         order by p.name asc, u.unit_number asc`,
        [organizationId]
      );

      const byProperty = new Map<
        string,
        { propertyId: string; propertyName: string; units: Array<{ id: string; label: string }> }
      >();

      for (const row of result.rows) {
        const entry = byProperty.get(row.property_id) ?? {
          propertyId: row.property_id,
          propertyName: row.property_name,
          units: []
        };
        if (row.unit_id && row.unit_number) {
          entry.units.push({ id: row.unit_id, label: row.unit_number });
        }
        byProperty.set(row.property_id, entry);
      }

      return [...byProperty.values()];
    },

    async getPortfolioCounts(organizationId: string): Promise<{
      propertyCount: number;
      unitCount: number;
      occupiedUnitCount: number;
    }> {
      const result = await client.query<{
        property_count: string | number;
        unit_count: string | number;
        occupied_unit_count: string | number;
      }>(
        `select
           (select count(*)::int from properties where organization_id = $1) as property_count,
           count(*)::int as unit_count,
           count(*) filter (where status = 'occupied')::int as occupied_unit_count
         from units
         where organization_id = $1`,
        [organizationId]
      );

      const row = result.rows[0];
      return {
        propertyCount: Number(row?.property_count ?? 0),
        unitCount: Number(row?.unit_count ?? 0),
        occupiedUnitCount: Number(row?.occupied_unit_count ?? 0)
      };
    }
  };
}

export function createPostgresOrganizationPropertyUnitRepositoryFromConnectionString(
  connectionString: string
): OrganizationPropertyUnitRepository {
  return createPostgresOrganizationPropertyUnitRepository(getSharedPool(connectionString));
}

export function createOrganizationPropertyUnitRepositoryFromEnv(
  source: DatabaseEnvSource
): ApiResult<OrganizationPropertyUnitRepository> {
  const envResult = readDatabaseEnv(source);
  if (!envResult.success) {
    return envResult;
  }

  return {
    success: true,
    data: createPostgresOrganizationPropertyUnitRepositoryFromConnectionString(
      envResult.data.connectionString
    )
  };
}
