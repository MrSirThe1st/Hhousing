import { createHash, randomBytes } from "node:crypto";
import { type Pool, type PoolClient, type QueryResultRow } from "pg";
import {
  CORE_MODULE_KEYS,
  FULL_RESELLER_ADMIN_PERMISSIONS,
  canTransitionSubscriptionStatus,
  initialCommercialSubscriptionStatus,
  normalizeResellerAdminPermissions,
  type Brand,
  type BrandHost,
  type BrandHostEnvironment,
  type BrandStatus,
  type CommercialPackage,
  type CommercialPackageBillingPeriod,
  type CommercialPackageStatus,
  type CoreModuleKey,
  type Organization,
  type OrganizationKind,
  type OrganizationSubscription,
  type OrganizationSubscriptionStatus,
  type PackageEntitlement,
  type ProvisioningAdminRole,
  type ProvisioningRequest,
  type ProvisioningRequestStatus,
  type CustomerRegistrationMode,
  type Reseller,
  type ResellerAdminAssignment,
  type ResellerAdminInvitation,
  type ResellerAdminStatus,
  type ResellerCustomerInvitation
} from "@hhousing/domain";
import { getSharedPool } from "../pg-pool";
import { readDatabaseEnv, type DatabaseEnvSource } from "../database/database-env";
import type {
  ActiveResellerAdminRecord,
  AcceptResellerCustomerInvitationInput,
  AcceptResellerCustomerInvitationResult,
  AssignCustomerPackageInput,
  BrandResellerRepository,
  CommercialPackageWithEntitlements,
  CreateCommercialPackageInput,
  CreateProvisioningRequestInput,
  CreatePublicResellerOrganizationInput,
  CreatePublicResellerOrganizationResult,
  CreateResellerAdminInvitationInput,
  CreateResellerCustomerInvitationInput,
  FulfillProvisioningRequestInput,
  FulfillProvisioningRequestResult,
  GrantResellerAdminInput,
  ListProvisioningRequestsInput,
  ResellerAuditLogRecord,
  ResellerCommercialReport,
  ResellerCommercialUsageAggregate,
  ResellerCommercialUsageRow,
  ResellerCustomerDetail,
  ResellerDashboardStats,
  UpdateCommercialPackageInput,
  UpdatePackageEntitlementsInput,
  UpdateResellerProfileInput,
  UpdateSubscriptionStatusInput
} from "./brand-reseller-record.types";

export interface BrandResellerQueryable {
  query<Row extends QueryResultRow>(
    text: string,
    values?: readonly unknown[]
  ): Promise<{ rows: Row[]; rowCount?: number | null }>;
}

export interface BrandResellerTransactionClient extends BrandResellerQueryable {
  connect(): Promise<PoolClient>;
}

interface BrandRow extends QueryResultRow {
  id: string;
  slug: string;
  display_name: string;
  primary_color: string;
  logo_url: string | null;
  logo_dark_url: string | null;
  favicon_url: string | null;
  support_email: string | null;
  tawk_property_id: string | null;
  tawk_widget_id: string | null;
  resend_from_name: string | null;
  resend_from_email: string | null;
  app_base_url: string | null;
  status: BrandStatus;
  primary_reseller_id?: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface BrandHostRow extends QueryResultRow {
  id: string;
  brand_id: string;
  hostname: string;
  environment: BrandHostEnvironment;
  is_primary: boolean;
  reseller_id?: string | null;
  created_at: Date | string;
}

interface ResellerRow extends QueryResultRow {
  id: string;
  slug: string;
  display_name: string;
  brand_id: string;
  status: "active" | "suspended";
  customer_registration_mode?: string;
  legal_name?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  contact_whatsapp?: string | null;
  website_url?: string | null;
  address?: string | null;
  city?: string | null;
  country?: string | null;
  primary_color?: string | null;
  logo_url?: string | null;
  logo_dark_url?: string | null;
  favicon_url?: string | null;
  support_email?: string | null;
  support_phone?: string | null;
  support_hours?: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface PackageRow extends QueryResultRow {
  id: string;
  reseller_id: string | null;
  code: string;
  name: string;
  description: string | null;
  status: CommercialPackageStatus;
  is_default?: boolean;
  list_price_amount?: string | number | null;
  list_price_currency?: string | null;
  billing_period?: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface ResellerAdminRow extends QueryResultRow {
  user_id: string;
  reseller_id: string;
  brand_id: string;
  email: string | null;
  status: ResellerAdminStatus;
  is_principal: boolean;
  permissions: unknown;
  created_at: Date | string;
}

interface ResellerAdminInvitationRow extends QueryResultRow {
  id: string;
  reseller_id: string;
  brand_id: string;
  contact_email: string;
  permissions: unknown;
  expires_at: Date | string;
  used_at: Date | string | null;
  revoked_at: Date | string | null;
  status: ResellerCustomerInvitation["status"];
  created_by_user_id: string | null;
  accepted_user_id: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface ResellerCustomerInvitationRow extends QueryResultRow {
  id: string;
  reseller_id: string;
  brand_id: string;
  package_id: string;
  organization_name: string;
  contact_email: string;
  contact_name: string | null;
  admin_role: ProvisioningAdminRole;
  expires_at: Date | string;
  used_at: Date | string | null;
  revoked_at: Date | string | null;
  status: "pending" | "accepted" | "expired" | "revoked";
  organization_id: string | null;
  provisioning_request_id: string | null;
  created_by_user_id: string;
  created_at: Date | string;
  updated_at: Date | string;
}

interface EntitlementRow extends QueryResultRow {
  package_id: string;
  module_key: CoreModuleKey;
  enabled: boolean;
}

interface SubscriptionRow extends QueryResultRow {
  id: string;
  organization_id: string;
  package_id: string;
  status: OrganizationSubscriptionStatus;
  starts_at: Date | string | null;
  ends_at: Date | string | null;
  updated_at: Date | string;
  updated_by_user_id: string | null;
  created_at: Date | string;
}

interface ProvisioningRequestRow extends QueryResultRow {
  id: string;
  reseller_id: string;
  requested_by_user_id: string;
  organization_name: string;
  package_id: string;
  contact_email: string;
  contact_name: string | null;
  admin_role: ProvisioningAdminRole;
  notes: string | null;
  status: ProvisioningRequestStatus;
  organization_id: string | null;
  idempotency_key: string | null;
  created_at: Date | string;
  updated_at: Date | string;
  activated_at: Date | string | null;
  activated_by_user_id: string | null;
}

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
  brand_id: string;
  reseller_id: string | null;
  org_kind?: string | null;
  reporting_currency?: string | null;
  principal_user_id?: string | null;
  verification_status?: string | null;
}

interface UsageRow extends QueryResultRow {
  organizationId: string;
  organizationName: string;
  organizationStatus: "active" | "suspended";
  packageId: string;
  packageCode: string;
  packageName: string;
  subscriptionStatus: OrganizationSubscriptionStatus;
  subscriptionStartsAt: string | Date | null;
  subscriptionEndsAt: string | Date | null;
  propertyCount: number;
  unitCount: number;
}

const BRAND_SELECT = `
  id, slug, display_name, primary_color, logo_url, logo_dark_url, favicon_url,
  support_email, tawk_property_id, tawk_widget_id, resend_from_name, resend_from_email,
  app_base_url, primary_reseller_id, status, created_at, updated_at
`;

const RESELLER_SELECT = `
  id, slug, display_name, brand_id, status, customer_registration_mode,
  legal_name, contact_email, contact_phone, contact_whatsapp, website_url,
  address, city, country, primary_color, logo_url, logo_dark_url, favicon_url,
  support_email, support_phone, support_hours, created_at, updated_at
`;

const RESELLER_SELECT_LEGACY = `
  id, slug, display_name, brand_id, status, customer_registration_mode,
  created_at, updated_at
`;

const PACKAGE_SELECT = `
  id, reseller_id, code, name, description, status, is_default,
  list_price_amount, list_price_currency, billing_period, created_at, updated_at
`;

const PACKAGE_SELECT_LEGACY = `
  id, reseller_id, code, name, description, status, is_default,
  created_at, updated_at
`;

function isUndefinedColumnError(error: unknown): boolean {
  return Boolean(
    error
    && typeof error === "object"
    && "code" in error
    && (error as { code?: string }).code === "42703"
  );
}

function isUndefinedTableError(error: unknown): boolean {
  return Boolean(
    error
    && typeof error === "object"
    && "code" in error
    && (error as { code?: string }).code === "42P01"
  );
}

async function queryWithColumnFallback<T extends QueryResultRow>(
  client: BrandResellerQueryable,
  primarySql: string,
  fallbackSql: string,
  params: unknown[]
): Promise<{ rows: T[]; rowCount?: number | null }> {
  try {
    return await client.query<T>(primarySql, params);
  } catch (error) {
    if (!isUndefinedColumnError(error)) {
      throw error;
    }
    return client.query<T>(fallbackSql, params);
  }
}

const RESELLER_ADMIN_INVITATION_SELECT = `
  id, reseller_id, brand_id, contact_email, permissions, expires_at, used_at,
  revoked_at, status, created_by_user_id::text as created_by_user_id,
  accepted_user_id::text as accepted_user_id, created_at, updated_at
`;

const INVITATION_SELECT = `
  id, reseller_id, brand_id, package_id, organization_name, contact_email, contact_name,
  admin_role, expires_at, used_at, revoked_at, status, organization_id,
  provisioning_request_id, created_by_user_id::text as created_by_user_id,
  created_at, updated_at
`;

const SUBSCRIPTION_SELECT = `
  id, organization_id, package_id, status, starts_at, ends_at,
  updated_at, updated_by_user_id::text as updated_by_user_id, created_at
`;

const PROVISIONING_SELECT = `
  id, reseller_id, requested_by_user_id::text as requested_by_user_id,
  organization_name, package_id, contact_email, contact_name, admin_role, notes,
  status, organization_id, idempotency_key, created_at, updated_at,
  activated_at, activated_by_user_id::text as activated_by_user_id
`;

const ORGANIZATION_SELECT = `
  id, name, logo_url, contact_email, contact_phone, contact_whatsapp, website_url,
  address, email_signature, status, created_at, registration_number, vat_number,
  capital, country, city, state, zip_code, platform_experience, brand_id, reseller_id,
  org_kind, reporting_currency, principal_user_id, verification_status
`;

const BRAND_HOST_SELECT = `
  id, brand_id, hostname, environment, is_primary, reseller_id, created_at
`;

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

function toIsoOrNull(value: Date | string | null): string | null {
  return value == null ? null : toIso(value);
}

function normalizeHostname(hostname: string): string {
  return hostname.trim().toLowerCase();
}

function hashInvitationToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function generateInvitationRawToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Detect missing brands / brand_hosts schema (0080 not applied). */
export function isBrandSchemaUnavailable(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code: unknown }).code)
      : "";
  if (code === "42P01" || code === "42703") {
    return true;
  }
  return (
    (/brands|brand_hosts|resellers|organization_subscriptions/i.test(message)
      && (/does not exist/i.test(message) || /undefined_table/i.test(message) || /undefined_column/i.test(message)))
    || /column ["']?brand_id["']? of relation/i.test(message)
    || /column ["']?reseller_id["']? of relation/i.test(message)
  );
}

function mapBrand(row: BrandRow): Brand {
  return {
    id: row.id,
    slug: row.slug,
    displayName: row.display_name,
    primaryColor: row.primary_color,
    logoUrl: row.logo_url,
    logoDarkUrl: row.logo_dark_url,
    faviconUrl: row.favicon_url,
    supportEmail: row.support_email,
    tawkPropertyId: row.tawk_property_id,
    tawkWidgetId: row.tawk_widget_id,
    resendFromName: row.resend_from_name,
    resendFromEmail: row.resend_from_email,
    appBaseUrl: row.app_base_url,
    primaryResellerId: row.primary_reseller_id ?? null,
    status: row.status,
    createdAtIso: toIso(row.created_at),
    updatedAtIso: toIso(row.updated_at)
  };
}

function mapBrandHost(row: BrandHostRow): BrandHost {
  return {
    id: row.id,
    brandId: row.brand_id,
    hostname: row.hostname,
    environment: row.environment,
    isPrimary: row.is_primary,
    resellerId: row.reseller_id ?? null,
    createdAtIso: toIso(row.created_at)
  };
}

function mapReseller(row: ResellerRow): Reseller {
  const mode = row.customer_registration_mode ?? "invitation_only";
  const customerRegistrationMode: CustomerRegistrationMode =
    mode === "public" || mode === "both" ? mode : "invitation_only";
  return {
    id: row.id,
    slug: row.slug,
    displayName: row.display_name,
    brandId: row.brand_id,
    status: row.status,
    customerRegistrationMode,
    legalName: row.legal_name ?? null,
    contactEmail: row.contact_email ?? null,
    contactPhone: row.contact_phone ?? null,
    contactWhatsapp: row.contact_whatsapp ?? null,
    websiteUrl: row.website_url ?? null,
    address: row.address ?? null,
    city: row.city ?? null,
    country: row.country ?? null,
    primaryColor: row.primary_color ?? null,
    logoUrl: row.logo_url ?? null,
    logoDarkUrl: row.logo_dark_url ?? null,
    faviconUrl: row.favicon_url ?? null,
    supportEmail: row.support_email ?? null,
    supportPhone: row.support_phone ?? null,
    supportHours: row.support_hours ?? null,
    createdAtIso: toIso(row.created_at),
    updatedAtIso: toIso(row.updated_at)
  };
}

function mapPackage(row: PackageRow): CommercialPackage {
  const currency = row.list_price_currency === "CDF" ? "CDF" : "USD";
  const billingPeriod: CommercialPackageBillingPeriod =
    row.billing_period === "yearly" ? "yearly" : "monthly";
  const amount =
    row.list_price_amount == null || row.list_price_amount === ""
      ? null
      : Number(row.list_price_amount);
  return {
    id: row.id,
    resellerId: row.reseller_id,
    code: row.code,
    name: row.name,
    description: row.description,
    status: row.status,
    isDefault: row.is_default ?? false,
    listPriceAmount: amount != null && Number.isFinite(amount) ? amount : null,
    listPriceCurrency: currency,
    billingPeriod,
    createdAtIso: toIso(row.created_at),
    updatedAtIso: toIso(row.updated_at)
  };
}

function mapResellerAdmin(row: ResellerAdminRow): ResellerAdminAssignment {
  return {
    userId: row.user_id,
    resellerId: row.reseller_id,
    brandId: row.brand_id,
    email: row.email,
    status: row.status,
    isPrincipal: row.is_principal === true,
    permissions: row.is_principal || row.permissions == null
      ? FULL_RESELLER_ADMIN_PERMISSIONS
      : normalizeResellerAdminPermissions(row.permissions),
    createdAtIso: toIso(row.created_at)
  };
}

function mapResellerAdminInvitation(
  row: ResellerAdminInvitationRow
): ResellerAdminInvitation {
  return {
    id: row.id,
    resellerId: row.reseller_id,
    brandId: row.brand_id,
    contactEmail: row.contact_email,
    permissions: normalizeResellerAdminPermissions(row.permissions),
    expiresAtIso: toIso(row.expires_at),
    usedAtIso: toIsoOrNull(row.used_at),
    revokedAtIso: toIsoOrNull(row.revoked_at),
    status: row.status,
    createdByUserId: row.created_by_user_id,
    acceptedUserId: row.accepted_user_id,
    createdAtIso: toIso(row.created_at),
    updatedAtIso: toIso(row.updated_at)
  };
}

function mapResellerCustomerInvitation(
  row: ResellerCustomerInvitationRow
): ResellerCustomerInvitation {
  return {
    id: row.id,
    resellerId: row.reseller_id,
    brandId: row.brand_id,
    packageId: row.package_id,
    organizationName: row.organization_name,
    contactEmail: row.contact_email,
    contactName: row.contact_name,
    adminRole: row.admin_role,
    expiresAtIso: toIso(row.expires_at),
    usedAtIso: toIsoOrNull(row.used_at),
    revokedAtIso: toIsoOrNull(row.revoked_at),
    status: row.status,
    organizationId: row.organization_id,
    provisioningRequestId: row.provisioning_request_id,
    createdByUserId: row.created_by_user_id,
    createdAtIso: toIso(row.created_at),
    updatedAtIso: toIso(row.updated_at)
  };
}

function mapEntitlement(row: EntitlementRow): PackageEntitlement {
  return {
    packageId: row.package_id,
    moduleKey: row.module_key,
    enabled: row.enabled
  };
}

function mapSubscription(row: SubscriptionRow): OrganizationSubscription {
  return {
    id: row.id,
    organizationId: row.organization_id,
    packageId: row.package_id,
    status: row.status,
    startsAtIso: toIsoOrNull(row.starts_at),
    endsAtIso: toIsoOrNull(row.ends_at),
    updatedAtIso: toIso(row.updated_at),
    updatedByUserId: row.updated_by_user_id,
    createdAtIso: toIso(row.created_at)
  };
}

function mapProvisioningRequest(row: ProvisioningRequestRow): ProvisioningRequest {
  return {
    id: row.id,
    resellerId: row.reseller_id,
    requestedByUserId: row.requested_by_user_id,
    organizationName: row.organization_name,
    packageId: row.package_id,
    contactEmail: row.contact_email,
    contactName: row.contact_name,
    adminRole: row.admin_role,
    notes: row.notes,
    status: row.status,
    organizationId: row.organization_id,
    idempotencyKey: row.idempotency_key,
    createdAtIso: toIso(row.created_at),
    updatedAtIso: toIso(row.updated_at),
    activatedAtIso: toIsoOrNull(row.activated_at),
    activatedByUserId: row.activated_by_user_id
  };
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
    brandId: row.brand_id,
    resellerId: row.reseller_id,
    orgKind: (row.org_kind ?? "customer") as OrganizationKind,
    reportingCurrency: row.reporting_currency?.trim() || "USD",
    principalUserId: row.principal_user_id ?? null,
    verificationStatus: row.verification_status === "verified" ? "verified" : "unverified"
  };
}

async function loadReseller(
  client: BrandResellerQueryable,
  resellerId: string
): Promise<Reseller | null> {
  const result = await queryWithColumnFallback<ResellerRow>(
    client,
    `select ${RESELLER_SELECT}
     from resellers
     where id = $1
     limit 1`,
    `select ${RESELLER_SELECT_LEGACY}
     from resellers
     where id = $1
     limit 1`,
    [resellerId]
  );
  return result.rows[0] ? mapReseller(result.rows[0]) : null;
}

async function resolveResellerIdForAttribution(
  client: BrandResellerQueryable,
  brand: Brand,
  host: BrandHost
): Promise<string | null> {
  if (host.resellerId) {
    return host.resellerId;
  }
  if (brand.primaryResellerId) {
    return brand.primaryResellerId;
  }

  const result = await client.query<{ id: string }>(
    `select id
     from resellers
     where brand_id = $1
       and status = 'active'
     order by created_at asc`,
    [brand.id]
  );
  if (result.rows.length === 1) {
    return result.rows[0].id;
  }
  return null;
}

async function loadResellerCustomerInvitation(
  client: BrandResellerQueryable,
  invitationId: string
): Promise<ResellerCustomerInvitation | null> {
  const result = await client.query<ResellerCustomerInvitationRow>(
    `select ${INVITATION_SELECT}
     from reseller_customer_invitations
     where id = $1
     limit 1`,
    [invitationId]
  );
  return result.rows[0] ? mapResellerCustomerInvitation(result.rows[0]) : null;
}

async function loadProvisioningRequest(
  client: BrandResellerQueryable,
  requestId: string
): Promise<ProvisioningRequest | null> {
  const result = await client.query<ProvisioningRequestRow>(
    `select ${PROVISIONING_SELECT}
     from provisioning_requests
     where id = $1
     limit 1`,
    [requestId]
  );
  return result.rows[0] ? mapProvisioningRequest(result.rows[0]) : null;
}

async function loadOrganization(
  client: BrandResellerQueryable,
  organizationId: string
): Promise<Organization | null> {
  const result = await client.query<OrganizationRow>(
    `select ${ORGANIZATION_SELECT}
     from organizations
     where id = $1
     limit 1`,
    [organizationId]
  );
  return result.rows[0] ? mapOrganization(result.rows[0]) : null;
}

async function loadSubscription(
  client: BrandResellerQueryable,
  organizationId: string
): Promise<OrganizationSubscription | null> {
  const result = await client.query<SubscriptionRow>(
    `select ${SUBSCRIPTION_SELECT}
     from organization_subscriptions
     where organization_id = $1
     limit 1`,
    [organizationId]
  );
  return result.rows[0] ? mapSubscription(result.rows[0]) : null;
}

export function createPostgresBrandResellerRepository(
  client: BrandResellerTransactionClient | Pool
): BrandResellerRepository {
  // Narrow Pool's overloaded query to the repository Queryable contract.
  const db: BrandResellerQueryable = client as BrandResellerQueryable;

  return {
    async getBrandById(brandId: string): Promise<Brand | null> {
      const result = await db.query<BrandRow>(
        `select ${BRAND_SELECT}
         from brands
         where id = $1
         limit 1`,
        [brandId]
      );
      return result.rows[0] ? mapBrand(result.rows[0]) : null;
    },

    async getBrandByHostname(hostname: string): Promise<Brand | null> {
      const normalized = normalizeHostname(hostname);
      if (!normalized) {
        return null;
      }

      try {
        const result = await db.query<BrandRow>(
          `select
             b.id, b.slug, b.display_name, b.primary_color, b.logo_url, b.logo_dark_url,
             b.favicon_url, b.support_email, b.tawk_property_id, b.tawk_widget_id,
             b.resend_from_name, b.resend_from_email, b.app_base_url, b.primary_reseller_id,
             b.status, b.created_at, b.updated_at
           from brand_hosts h
           join brands b on b.id = h.brand_id
           where lower(h.hostname) = $1
           limit 1`,
          [normalized]
        );
        return result.rows[0] ? mapBrand(result.rows[0]) : null;
      } catch (error) {
        if (isBrandSchemaUnavailable(error)) {
          throw new Error("BRAND_SCHEMA_UNAVAILABLE");
        }
        throw error;
      }
    },

    async getBrandHostByHostname(hostname: string): Promise<BrandHost | null> {
      const normalized = normalizeHostname(hostname);
      if (!normalized) {
        return null;
      }

      try {
        const result = await db.query<BrandHostRow>(
          `select ${BRAND_HOST_SELECT}
           from brand_hosts
           where lower(hostname) = $1
           limit 1`,
          [normalized]
        );
        return result.rows[0] ? mapBrandHost(result.rows[0]) : null;
      } catch (error) {
        if (isBrandSchemaUnavailable(error)) {
          throw new Error("BRAND_SCHEMA_UNAVAILABLE");
        }
        throw error;
      }
    },

    async listBrandHosts(brandId: string): Promise<BrandHost[]> {
      const result = await db.query<BrandHostRow>(
        `select ${BRAND_HOST_SELECT}
         from brand_hosts
         where brand_id = $1
         order by is_primary desc, hostname asc`,
        [brandId]
      );
      return result.rows.map(mapBrandHost);
    },

    async resolveResellerAttribution(hostname: string): Promise<{
      brand: Brand;
      host: BrandHost;
      reseller: Reseller;
    } | null> {
      const host = await this.getBrandHostByHostname(hostname);
      if (!host) {
        return null;
      }

      const brand = await this.getBrandById(host.brandId);
      if (!brand) {
        return null;
      }

      const resellerId = await resolveResellerIdForAttribution(db, brand, host);
      if (!resellerId) {
        return null;
      }

      const reseller = await loadReseller(db, resellerId);
      if (!reseller || reseller.status !== "active") {
        return null;
      }

      return { brand, host, reseller };
    },

    async getResellerById(resellerId: string): Promise<Reseller | null> {
      return loadReseller(db, resellerId);
    },

    async getDefaultPackageForReseller(
      resellerId: string
    ): Promise<CommercialPackage | null> {
      // Fail closed: only an explicitly marked default package is eligible for public signup.
      const defaultResult = await queryWithColumnFallback<PackageRow>(
        db,
        `select ${PACKAGE_SELECT}
         from commercial_packages
         where reseller_id = $1
           and status = 'active'
           and is_default = true
           and code <> 'official_core'
         limit 1`,
        `select ${PACKAGE_SELECT_LEGACY}
         from commercial_packages
         where reseller_id = $1
           and status = 'active'
           and is_default = true
           and code <> 'official_core'
         limit 1`,
        [resellerId]
      );
      return defaultResult.rows[0] ? mapPackage(defaultResult.rows[0]) : null;
    },

    async isActiveResellerAdmin(
      userId: string,
      brandId?: string | null
    ): Promise<ActiveResellerAdminRecord | null> {
      const result = await db.query<{ resellerId: string; brandId: string }>(
        `select
           ra.reseller_id as "resellerId",
           r.brand_id as "brandId"
         from reseller_admins ra
         join resellers r on r.id = ra.reseller_id
         where ra.user_id = $1::uuid
           and ra.status = 'active'
           and r.status = 'active'
           and ($2::text is null or r.brand_id = $2)
         order by ra.created_at asc`,
        [userId, brandId ?? null]
      );
      if (result.rows.length !== 1) {
        return null;
      }
      const row = result.rows[0];
      return row ? { resellerId: row.resellerId, brandId: row.brandId } : null;
    },

    async grantResellerAdmin(
      input: GrantResellerAdminInput
    ): Promise<ActiveResellerAdminRecord> {
      const reseller = await db.query<{ brand_id: string; status: string }>(
        `select brand_id, status from resellers where id = $1 limit 1`,
        [input.resellerId]
      );
      const resellerRow = reseller.rows[0];
      if (!resellerRow) {
        throw new Error("RESELLER_NOT_FOUND");
      }
      if (resellerRow.status !== "active") {
        throw new Error("RESELLER_NOT_ACTIVE");
      }

      const permissions = JSON.stringify(
        input.permissions ?? FULL_RESELLER_ADMIN_PERMISSIONS
      );
      try {
        await db.query(
          `insert into reseller_admins (user_id, reseller_id, status, created_by_user_id, permissions)
           values ($1::uuid, $2, 'active', $3::uuid, $4::jsonb)
           on conflict (user_id, reseller_id) do update set
             status = 'active',
             permissions = case
               when $5::boolean then excluded.permissions
               else reseller_admins.permissions
             end,
             created_by_user_id = coalesce(
               excluded.created_by_user_id,
               reseller_admins.created_by_user_id
             )`,
          [
            input.userId,
            input.resellerId,
            input.createdByUserId,
            permissions,
            input.permissions != null
          ]
        );
      } catch (error) {
        if (!isUndefinedColumnError(error)) {
          throw error;
        }
        await db.query(
          `insert into reseller_admins (user_id, reseller_id, status, created_by_user_id)
           values ($1::uuid, $2, 'active', $3::uuid)
           on conflict (user_id, reseller_id) do update set
             status = 'active',
             created_by_user_id = coalesce(
               excluded.created_by_user_id,
               reseller_admins.created_by_user_id
             )`,
          [input.userId, input.resellerId, input.createdByUserId]
        );
      }

      // Operational membership is not granted automatically. Only the designated
      // reseller principal is attached to the official operating organization.
      const principal = await db.query<{ is_principal: boolean }>(
        `select is_principal
         from reseller_admins
         where user_id = $1::uuid
           and reseller_id = $2
           and status = 'active'
         limit 1`,
        [input.userId, input.resellerId]
      );
      if (principal.rows[0]?.is_principal === true) {
        const operating = await db.query<{ id: string }>(
          `select id
           from organizations
           where reseller_id = $1
             and org_kind = 'reseller_operating'
             and status = 'active'
           limit 1`,
          [input.resellerId]
        );
        const operatingOrgId = operating.rows[0]?.id;
        if (operatingOrgId) {
          await db.query(
            `insert into organization_memberships (
               id, organization_id, user_id, role, status, can_own_properties
             ) values (
               $1, $2, $3::uuid, 'operator', 'active', true
             )
             on conflict (organization_id, user_id) do update set
               status = 'active',
               role = 'operator',
               can_own_properties = true`,
            [
              `mem_official_${operatingOrgId}_${input.userId}`,
              operatingOrgId,
              input.userId
            ]
          );
        }
      }

      return {
        resellerId: input.resellerId,
        brandId: resellerRow.brand_id
      };
    },

    async getOrganizationById(organizationId: string): Promise<Organization | null> {
      return loadOrganization(client, organizationId);
    },

    async listPackagesForReseller(resellerId: string): Promise<CommercialPackage[]> {
      const result = await queryWithColumnFallback<PackageRow>(
        db,
        `select ${PACKAGE_SELECT}
         from commercial_packages
         where reseller_id = $1
           and code <> 'official_core'
         order by code asc`,
        `select ${PACKAGE_SELECT_LEGACY}
         from commercial_packages
         where reseller_id = $1
           and code <> 'official_core'
         order by code asc`,
        [resellerId]
      );
      return result.rows.map(mapPackage);
    },

    async getPackageWithEntitlements(
      packageId: string,
      expectedResellerId?: string
    ): Promise<CommercialPackageWithEntitlements | null> {
      const pkgResult = await queryWithColumnFallback<PackageRow>(
        db,
        `select ${PACKAGE_SELECT}
         from commercial_packages
         where id = $1
         limit 1`,
        `select ${PACKAGE_SELECT_LEGACY}
         from commercial_packages
         where id = $1
         limit 1`,
        [packageId]
      );
      const pkgRow = pkgResult.rows[0];
      if (!pkgRow) {
        return null;
      }

      if (
        expectedResellerId != null &&
        pkgRow.reseller_id !== expectedResellerId
      ) {
        throw new Error("PACKAGE_RESELLER_MISMATCH");
      }

      const entResult = await db.query<EntitlementRow>(
        `select package_id, module_key, enabled
         from package_entitlements
         where package_id = $1
         order by module_key asc`,
        [packageId]
      );

      return {
        package: mapPackage(pkgRow),
        entitlements: entResult.rows.map(mapEntitlement)
      };
    },

    async createPackage(
      input: CreateCommercialPackageInput
    ): Promise<CommercialPackageWithEntitlements> {
      const code = input.code.trim().toLowerCase();
      if (!code) {
        throw new Error("COMMERCIAL_PACKAGE_CODE_REQUIRED");
      }
      if (code === "official_core") {
        throw new Error("RESERVED_PACKAGE_CODE");
      }

      const entitlementRows =
        input.entitlements != null && input.entitlements.length > 0
          ? input.entitlements
          : CORE_MODULE_KEYS.map((moduleKey) => ({ moduleKey, enabled: true }));

      let insertPkg;
      try {
        insertPkg = await db.query<PackageRow>(
          `insert into commercial_packages (
             id, reseller_id, code, name, description, status,
             list_price_amount, list_price_currency, billing_period
           ) values ($1, $2, $3, $4, $5, 'active', $6, $7, $8)
           returning ${PACKAGE_SELECT}`,
          [
            input.id,
            input.resellerId,
            code,
            input.name.trim(),
            input.description?.trim() || null,
            input.listPriceAmount ?? null,
            input.listPriceCurrency === "CDF" ? "CDF" : "USD",
            input.billingPeriod === "yearly" ? "yearly" : "monthly"
          ]
        );
      } catch (error) {
        if (!isUndefinedColumnError(error)) {
          throw error;
        }
        insertPkg = await db.query<PackageRow>(
          `insert into commercial_packages (
             id, reseller_id, code, name, description, status
           ) values ($1, $2, $3, $4, $5, 'active')
           returning ${PACKAGE_SELECT_LEGACY}`,
          [
            input.id,
            input.resellerId,
            code,
            input.name.trim(),
            input.description?.trim() || null
          ]
        );
      }
      const pkgRow = insertPkg.rows[0];
      if (!pkgRow) {
        throw new Error("COMMERCIAL_PACKAGE_INSERT_FAILED");
      }

      for (const entitlement of entitlementRows) {
        await db.query(
          `insert into package_entitlements (package_id, module_key, enabled)
           values ($1, $2, $3)
           on conflict (package_id, module_key) do update set enabled = excluded.enabled`,
          [input.id, entitlement.moduleKey, entitlement.enabled]
        );
      }

      const created = await this.getPackageWithEntitlements(input.id, input.resellerId);
      if (!created) {
        throw new Error("COMMERCIAL_PACKAGE_LOAD_FAILED");
      }
      return created;
    },

    async updatePackageEntitlements(
      input: UpdatePackageEntitlementsInput
    ): Promise<CommercialPackageWithEntitlements> {
      const existing = await this.getPackageWithEntitlements(
        input.packageId,
        input.expectedResellerId
      );
      if (!existing || existing.package.code === "official_core") {
        throw new Error("COMMERCIAL_PACKAGE_NOT_FOUND");
      }

      for (const entitlement of input.entitlements) {
        await db.query(
          `insert into package_entitlements (package_id, module_key, enabled)
           values ($1, $2, $3)
           on conflict (package_id, module_key) do update set enabled = excluded.enabled`,
          [input.packageId, entitlement.moduleKey, entitlement.enabled]
        );
      }

      await db.query(
        `update commercial_packages set updated_at = now() where id = $1`,
        [input.packageId]
      );

      const updated = await this.getPackageWithEntitlements(
        input.packageId,
        input.expectedResellerId
      );
      if (!updated) {
        throw new Error("COMMERCIAL_PACKAGE_LOAD_FAILED");
      }
      return updated;
    },

    async getOrganizationSubscription(
      organizationId: string
    ): Promise<OrganizationSubscription | null> {
      return loadSubscription(client, organizationId);
    },

    async updateSubscriptionStatus(
      input: UpdateSubscriptionStatusInput
    ): Promise<OrganizationSubscription> {
      const existing = await loadSubscription(client, input.organizationId);
      if (!existing) {
        throw new Error("ORGANIZATION_SUBSCRIPTION_NOT_FOUND");
      }

      const official = await db.query<{ org_kind: string | null }>(
        `select org_kind from organizations where id = $1 limit 1`,
        [input.organizationId]
      );
      if (
        official.rows[0]?.org_kind === "reseller_operating"
        || official.rows[0]?.org_kind === "platform_operating"
      ) {
        if (input.toStatus !== "active") {
          throw new Error("OFFICIAL_ORGANIZATION_PROTECTED");
        }
      }

      if (
        !canTransitionSubscriptionStatus({
          from: existing.status,
          to: input.toStatus,
          actor: input.actor
        })
      ) {
        throw new Error("SUBSCRIPTION_STATUS_TRANSITION_DENIED");
      }

      if (existing.status === input.toStatus) {
        return existing;
      }

      const result = await db.query<SubscriptionRow>(
        `update organization_subscriptions
         set status = $2,
             updated_at = now(),
             updated_by_user_id = $3::uuid,
             starts_at = case
               when $2 = 'active' and starts_at is null then now()
               else starts_at
             end,
             ends_at = case
               when $2 in ('cancelled', 'suspended') then now()
               when $2 in ('active', 'past_due') then null
               else ends_at
             end
         where organization_id = $1
         returning ${SUBSCRIPTION_SELECT}`,
        [input.organizationId, input.toStatus, input.updatedByUserId]
      );

      const row = result.rows[0];
      if (!row) {
        throw new Error("ORGANIZATION_SUBSCRIPTION_UPDATE_FAILED");
      }
      return mapSubscription(row);
    },

    async createProvisioningRequest(
      input: CreateProvisioningRequestInput
    ): Promise<ProvisioningRequest> {
      const idempotencyKey = input.idempotencyKey?.trim() || null;

      if (idempotencyKey) {
        const existing = await db.query<ProvisioningRequestRow>(
          `select ${PROVISIONING_SELECT}
           from provisioning_requests
           where reseller_id = $1
             and idempotency_key = $2
           limit 1`,
          [input.resellerId, idempotencyKey]
        );
        if (existing.rows[0]) {
          return mapProvisioningRequest(existing.rows[0]);
        }
      }

      const pkg = await this.getPackageWithEntitlements(
        input.packageId,
        input.resellerId
      );
      if (!pkg || pkg.package.code === "official_core") {
        throw new Error("COMMERCIAL_PACKAGE_NOT_FOUND");
      }

      try {
        const result = await db.query<ProvisioningRequestRow>(
          `insert into provisioning_requests (
             id, reseller_id, requested_by_user_id, organization_name, package_id,
             contact_email, contact_name, admin_role, notes, status, idempotency_key
           ) values (
             $1, $2, $3::uuid, $4, $5,
             $6, $7, $8, $9, 'requested', $10
           )
           returning ${PROVISIONING_SELECT}`,
          [
            input.id,
            input.resellerId,
            input.requestedByUserId,
            input.organizationName,
            input.packageId,
            input.contactEmail,
            input.contactName ?? null,
            input.adminRole,
            input.notes ?? null,
            idempotencyKey
          ]
        );

        const row = result.rows[0];
        if (!row) {
          throw new Error("PROVISIONING_REQUEST_INSERT_FAILED");
        }
        return mapProvisioningRequest(row);
      } catch (error) {
        // Concurrent create with same reseller_id+idempotency_key → return winner.
        if (idempotencyKey) {
          const existing = await db.query<ProvisioningRequestRow>(
            `select ${PROVISIONING_SELECT}
             from provisioning_requests
             where reseller_id = $1
               and idempotency_key = $2
             limit 1`,
            [input.resellerId, idempotencyKey]
          );
          if (existing.rows[0]) {
            return mapProvisioningRequest(existing.rows[0]);
          }
        }
        throw error;
      }
    },

    async getProvisioningRequestById(
      requestId: string
    ): Promise<ProvisioningRequest | null> {
      return loadProvisioningRequest(client, requestId);
    },

    async listProvisioningRequests(
      input: ListProvisioningRequestsInput
    ): Promise<ProvisioningRequest[]> {
      const limit = Math.min(Math.max(input.limit ?? 100, 1), 500);
      const statuses =
        input.statuses != null && input.statuses.length > 0 ? [...input.statuses] : null;

      const result = await db.query<ProvisioningRequestRow>(
        `select ${PROVISIONING_SELECT}
         from provisioning_requests
         where ($1::text is null or reseller_id = $1)
           and ($2::text[] is null or status = any($2::text[]))
         order by created_at desc
         limit $3`,
        [input.resellerId ?? null, statuses, limit]
      );
      return result.rows.map(mapProvisioningRequest);
    },

    async fulfillProvisioningRequest(
      input: FulfillProvisioningRequestInput
    ): Promise<FulfillProvisioningRequestResult> {
      if (!("connect" in client) || typeof client.connect !== "function") {
        throw new Error("BRAND_RESELLER_REPOSITORY_REQUIRES_POOL");
      }

      const poolClient = await client.connect();
      try {
        await poolClient.query("begin");

        // Row lock prevents concurrent fulfill races.
        const locked = await poolClient.query<ProvisioningRequestRow>(
          `select ${PROVISIONING_SELECT}
           from provisioning_requests
           where id = $1
           for update`,
          [input.requestId]
        );
        const request = locked.rows[0]
          ? mapProvisioningRequest(locked.rows[0])
          : null;
        if (!request) {
          throw new Error("PROVISIONING_REQUEST_NOT_FOUND");
        }

        if (request.status === "activated" && request.organizationId) {
          const organization = await loadOrganization(poolClient, request.organizationId);
          if (!organization) {
            throw new Error("PROVISIONING_ACTIVATED_ORG_MISSING");
          }
          const subscription = await loadSubscription(poolClient, request.organizationId);
          if (!subscription) {
            throw new Error("PROVISIONING_ACTIVATED_SUBSCRIPTION_MISSING");
          }
          const membership = await poolClient.query<{ id: string }>(
            `select id
             from organization_memberships
             where organization_id = $1
               and user_id = $2
             order by created_at asc
             limit 1`,
            [request.organizationId, input.adminUserId]
          );
          const membershipId = membership.rows[0]?.id;
          if (!membershipId) {
            throw new Error("PROVISIONING_IDEMPOTENT_ADMIN_MISMATCH");
          }
          await poolClient.query("commit");
          return {
            alreadyActivated: true,
            organization,
            request,
            subscription,
            membershipId
          };
        }

        if (
          request.status !== "requested" &&
          request.status !== "approved_commercial" &&
          request.status !== "provisioning"
        ) {
          throw new Error("PROVISIONING_REQUEST_NOT_FULFILLABLE");
        }

        const reseller = await poolClient.query<{ brand_id: string }>(
          `select brand_id from resellers where id = $1 limit 1`,
          [request.resellerId]
        );
        const brandId = reseller.rows[0]?.brand_id;
        if (!brandId) {
          throw new Error("RESELLER_NOT_FOUND");
        }

        const pkgResult = await queryWithColumnFallback<PackageRow>(
          poolClient,
          `select ${PACKAGE_SELECT}
           from commercial_packages
           where id = $1
           limit 1`,
          `select ${PACKAGE_SELECT_LEGACY}
           from commercial_packages
           where id = $1
           limit 1`,
          [request.packageId]
        );
        const pkgRow = pkgResult.rows[0];
        if (!pkgRow || pkgRow.code === "official_core") {
          throw new Error("COMMERCIAL_PACKAGE_NOT_FOUND");
        }
        if (pkgRow.reseller_id !== request.resellerId) {
          throw new Error("PACKAGE_RESELLER_MISMATCH");
        }

        await poolClient.query(
          `update provisioning_requests
           set status = 'provisioning', updated_at = now()
           where id = $1
             and status in ('requested', 'approved_commercial', 'provisioning')`,
          [input.requestId]
        );

        const nameCheck = await poolClient.query<{ count: string }>(
          `select count(*) as count from organizations where lower(name) = lower($1)`,
          [request.organizationName]
        );
        if (parseInt(nameCheck.rows[0]?.count ?? "0", 10) > 0) {
          throw new Error("ORGANIZATION_ALREADY_EXISTS");
        }

        const orgResult = await poolClient.query<OrganizationRow>(
          `insert into organizations (id, name, brand_id, reseller_id, org_kind, contact_email, principal_user_id)
           values ($1, $2, $3, $4, 'customer', $5, $6)
           returning ${ORGANIZATION_SELECT}`,
          [
            input.organizationId,
            request.organizationName,
            brandId,
            request.resellerId,
            request.contactEmail,
            input.adminUserId
          ]
        );
        const organization = mapOrganization(orgResult.rows[0]);

        const canOwnProperties = request.adminRole === "operator";
        await poolClient.query(
          `insert into organization_memberships (
             id, organization_id, user_id, role, status, can_own_properties
           ) values ($1, $2, $3, $4, 'active', $5)`,
          [
            input.membershipId,
            input.organizationId,
            input.adminUserId,
            request.adminRole,
            canOwnProperties
          ]
        );

        const subscriptionResult = await poolClient.query<SubscriptionRow>(
          `insert into organization_subscriptions (
             id, organization_id, package_id, status, starts_at, updated_by_user_id
           ) values ($1, $2, $3, 'active', now(), $4::uuid)
           returning ${SUBSCRIPTION_SELECT}`,
          [
            input.subscriptionId,
            input.organizationId,
            request.packageId,
            input.activatedByUserId
          ]
        );
        const subscription = mapSubscription(subscriptionResult.rows[0]);

        const activatedResult = await poolClient.query<ProvisioningRequestRow>(
          `update provisioning_requests
           set status = 'activated',
               organization_id = $2,
               activated_at = now(),
               activated_by_user_id = $3::uuid,
               updated_at = now()
           where id = $1
           returning ${PROVISIONING_SELECT}`,
          [input.requestId, input.organizationId, input.activatedByUserId]
        );

        await poolClient.query("commit");

        return {
          alreadyActivated: false,
          organization,
          request: mapProvisioningRequest(activatedResult.rows[0]),
          subscription,
          membershipId: input.membershipId
        };
      } catch (error) {
        try {
          await poolClient.query("rollback");
        } catch {
          // ignore rollback errors
        }
        throw error;
      } finally {
        poolClient.release();
      }
    },

    async createResellerCustomerInvitation(
      input: CreateResellerCustomerInvitationInput
    ): Promise<{ invitation: ResellerCustomerInvitation; rawToken: string }> {
      const pkg = await this.getPackageWithEntitlements(input.packageId, input.resellerId);
      if (!pkg || pkg.package.code === "official_core") {
        throw new Error("COMMERCIAL_PACKAGE_NOT_FOUND");
      }

      const rawToken = generateInvitationRawToken();
      const tokenHash = hashInvitationToken(rawToken);
      const contactEmail = input.contactEmail.trim();

      await db.query(
        `update reseller_customer_invitations
         set status = 'revoked',
             revoked_at = now(),
             updated_at = now()
         where reseller_id = $1
           and lower(contact_email) = lower($2)
           and status = 'pending'
           and revoked_at is null`,
        [input.resellerId, contactEmail]
      );

      const result = await db.query<ResellerCustomerInvitationRow>(
        `insert into reseller_customer_invitations (
           id, reseller_id, brand_id, package_id, organization_name, contact_email,
           contact_name, admin_role, token_hash, expires_at, created_by_user_id
         ) values (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9, $10::timestamptz, $11::uuid
         )
         returning ${INVITATION_SELECT}`,
        [
          input.id,
          input.resellerId,
          input.brandId,
          input.packageId,
          input.organizationName.trim(),
          contactEmail,
          input.contactName?.trim() || null,
          input.adminRole,
          tokenHash,
          input.expiresAtIso,
          input.createdByUserId
        ]
      );

      const row = result.rows[0];
      if (!row) {
        throw new Error("RESELLER_CUSTOMER_INVITATION_INSERT_FAILED");
      }

      return {
        invitation: mapResellerCustomerInvitation(row),
        rawToken
      };
    },

    async getResellerCustomerInvitationByTokenHash(
      tokenHash: string
    ): Promise<ResellerCustomerInvitation | null> {
      const result = await db.query<ResellerCustomerInvitationRow>(
        `select ${INVITATION_SELECT}
         from reseller_customer_invitations
         where token_hash = $1
         limit 1`,
        [tokenHash]
      );
      return result.rows[0] ? mapResellerCustomerInvitation(result.rows[0]) : null;
    },

    async listResellerCustomerInvitations(
      resellerId: string
    ): Promise<ResellerCustomerInvitation[]> {
      const result = await db.query<ResellerCustomerInvitationRow>(
        `select ${INVITATION_SELECT}
         from reseller_customer_invitations
         where reseller_id = $1
         order by created_at desc`,
        [resellerId]
      );
      return result.rows.map(mapResellerCustomerInvitation);
    },

    async revokeResellerCustomerInvitation(
      id: string,
      expectedResellerId: string
    ): Promise<ResellerCustomerInvitation> {
      const result = await db.query<ResellerCustomerInvitationRow>(
        `update reseller_customer_invitations
         set status = 'revoked',
             revoked_at = now(),
             updated_at = now()
         where id = $1
           and reseller_id = $2
           and status = 'pending'
         returning ${INVITATION_SELECT}`,
        [id, expectedResellerId]
      );

      const row = result.rows[0];
      if (!row) {
        const existing = await loadResellerCustomerInvitation(db, id);
        if (!existing) {
          throw new Error("RESELLER_CUSTOMER_INVITATION_NOT_FOUND");
        }
        if (existing.resellerId !== expectedResellerId) {
          throw new Error("RESELLER_CUSTOMER_INVITATION_RESELLER_MISMATCH");
        }
        throw new Error("RESELLER_CUSTOMER_INVITATION_NOT_REVOCABLE");
      }

      return mapResellerCustomerInvitation(row);
    },

    async acceptResellerCustomerInvitation(
      input: AcceptResellerCustomerInvitationInput
    ): Promise<AcceptResellerCustomerInvitationResult> {
      if (!("connect" in client) || typeof client.connect !== "function") {
        throw new Error("BRAND_RESELLER_REPOSITORY_REQUIRES_POOL");
      }

      const poolClient = await client.connect();
      try {
        await poolClient.query("begin");

        const locked = await poolClient.query<ResellerCustomerInvitationRow>(
          `select ${INVITATION_SELECT}
           from reseller_customer_invitations
           where token_hash = $1
           for update`,
          [input.tokenHash]
        );
        const invitationRow = locked.rows[0];
        if (!invitationRow) {
          throw new Error("RESELLER_CUSTOMER_INVITATION_NOT_FOUND");
        }
        const invitation = mapResellerCustomerInvitation(invitationRow);

        if (invitation.brandId !== input.expectedBrandId) {
          throw new Error("RESELLER_CUSTOMER_INVITATION_BRAND_MISMATCH");
        }

        if (invitation.status === "accepted" && invitation.organizationId) {
          const organization = await loadOrganization(poolClient, invitation.organizationId);
          if (!organization) {
            throw new Error("RESELLER_CUSTOMER_INVITATION_ORG_MISSING");
          }
          const subscription = await loadSubscription(poolClient, invitation.organizationId);
          if (!subscription) {
            throw new Error("RESELLER_CUSTOMER_INVITATION_SUBSCRIPTION_MISSING");
          }
          const membership = await poolClient.query<{ id: string }>(
            `select id
             from organization_memberships
             where organization_id = $1
               and user_id = $2::uuid
             order by created_at asc
             limit 1`,
            [invitation.organizationId, input.adminUserId]
          );
          const membershipId = membership.rows[0]?.id;
          if (!membershipId) {
            throw new Error("RESELLER_CUSTOMER_INVITATION_ADMIN_MISMATCH");
          }
          await poolClient.query("commit");
          return {
            alreadyAccepted: true,
            organization,
            invitation,
            subscription,
            membershipId
          };
        }

        if (invitation.status !== "pending") {
          throw new Error("RESELLER_CUSTOMER_INVITATION_NOT_PENDING");
        }

        if (invitation.revokedAtIso) {
          throw new Error("RESELLER_CUSTOMER_INVITATION_REVOKED");
        }

        const expiresAt = new Date(invitation.expiresAtIso);
        if (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= Date.now()) {
          await poolClient.query(
            `update reseller_customer_invitations
             set status = 'expired', updated_at = now()
             where id = $1`,
            [invitation.id]
          );
          throw new Error("RESELLER_CUSTOMER_INVITATION_EXPIRED");
        }

        const pkgResult = await queryWithColumnFallback<PackageRow>(
          poolClient,
          `select ${PACKAGE_SELECT}
           from commercial_packages
           where id = $1
           limit 1`,
          `select ${PACKAGE_SELECT_LEGACY}
           from commercial_packages
           where id = $1
           limit 1`,
          [invitation.packageId]
        );
        const pkgRow = pkgResult.rows[0];
        if (!pkgRow || pkgRow.reseller_id !== invitation.resellerId || pkgRow.code === "official_core") {
          throw new Error("COMMERCIAL_PACKAGE_NOT_FOUND");
        }
        const mappedPkg = mapPackage(pkgRow);
        const subscriptionStatus = initialCommercialSubscriptionStatus({
          source: "invite",
          packageStatus: mappedPkg.status,
          packageIsDefault: mappedPkg.isDefault
        });

        const nameCheck = await poolClient.query<{ count: string }>(
          `select count(*) as count from organizations where lower(name) = lower($1)`,
          [invitation.organizationName]
        );
        if (parseInt(nameCheck.rows[0]?.count ?? "0", 10) > 0) {
          throw new Error("ORGANIZATION_ALREADY_EXISTS");
        }

        const orgResult = await poolClient.query<OrganizationRow>(
          `insert into organizations (
             id, name, brand_id, reseller_id, org_kind, contact_email, principal_user_id
           ) values ($1, $2, $3, $4, 'customer', $5, $6)
           returning ${ORGANIZATION_SELECT}`,
          [
            input.organizationId,
            invitation.organizationName,
            invitation.brandId,
            invitation.resellerId,
            invitation.contactEmail,
            input.adminUserId
          ]
        );
        const organization = mapOrganization(orgResult.rows[0]);

        const canOwnProperties = invitation.adminRole === "operator";
        await poolClient.query(
          `insert into organization_memberships (
             id, organization_id, user_id, role, status, can_own_properties
           ) values ($1, $2, $3::uuid, $4, 'active', $5)`,
          [
            input.membershipId,
            input.organizationId,
            input.adminUserId,
            invitation.adminRole,
            canOwnProperties
          ]
        );

        const subscriptionResult = await poolClient.query<SubscriptionRow>(
          `insert into organization_subscriptions (
             id, organization_id, package_id, status, starts_at, updated_by_user_id
           ) values ($1, $2, $3, $4, now(), $5::uuid)
           returning ${SUBSCRIPTION_SELECT}`,
          [
            input.subscriptionId,
            input.organizationId,
            invitation.packageId,
            subscriptionStatus,
            input.adminUserId
          ]
        );
        const subscription = mapSubscription(subscriptionResult.rows[0]);

        const provisioningRequestId = `prov_inv_${invitation.id}`;
        await poolClient.query(
          `insert into provisioning_requests (
             id, reseller_id, requested_by_user_id, organization_name, package_id,
             contact_email, contact_name, admin_role, status, organization_id, source,
             activated_at, activated_by_user_id
           ) values (
             $1, $2, $3::uuid, $4, $5,
             $6, $7, $8, 'activated', $9, 'invite',
             now(), $10::uuid
           )
           on conflict (id) do nothing`,
          [
            provisioningRequestId,
            invitation.resellerId,
            invitation.createdByUserId,
            invitation.organizationName,
            invitation.packageId,
            invitation.contactEmail,
            invitation.contactName,
            invitation.adminRole,
            input.organizationId,
            input.adminUserId
          ]
        );

        const acceptedResult = await poolClient.query<ResellerCustomerInvitationRow>(
          `update reseller_customer_invitations
           set status = 'accepted',
               used_at = now(),
               organization_id = $2,
               provisioning_request_id = $3,
               updated_at = now()
           where id = $1
           returning ${INVITATION_SELECT}`,
          [invitation.id, input.organizationId, provisioningRequestId]
        );

        const acceptedRow = acceptedResult.rows[0];
        if (!acceptedRow) {
          throw new Error("RESELLER_CUSTOMER_INVITATION_ACCEPT_FAILED");
        }

        await poolClient.query("commit");

        return {
          alreadyAccepted: false,
          organization,
          invitation: mapResellerCustomerInvitation(acceptedRow),
          subscription,
          membershipId: input.membershipId
        };
      } catch (error) {
        try {
          await poolClient.query("rollback");
        } catch {
          // ignore rollback errors
        }
        throw error;
      } finally {
        poolClient.release();
      }
    },

    async createPublicResellerOrganization(
      input: CreatePublicResellerOrganizationInput
    ): Promise<CreatePublicResellerOrganizationResult> {
      if (!("connect" in client) || typeof client.connect !== "function") {
        throw new Error("BRAND_RESELLER_REPOSITORY_REQUIRES_POOL");
      }

      const pkg = await this.getPackageWithEntitlements(input.packageId, input.resellerId);
      if (!pkg || pkg.package.code === "official_core") {
        throw new Error("COMMERCIAL_PACKAGE_NOT_FOUND");
      }
      const subscriptionStatus = initialCommercialSubscriptionStatus({
        source: "public_registration",
        packageStatus: pkg.package.status,
        packageIsDefault: pkg.package.isDefault
      });

      const poolClient = await client.connect();
      try {
        await poolClient.query("begin");

        const nameCheck = await poolClient.query<{ count: string }>(
          `select count(*) as count from organizations where lower(name) = lower($1)`,
          [input.name]
        );
        if (parseInt(nameCheck.rows[0]?.count ?? "0", 10) > 0) {
          throw new Error("ORGANIZATION_ALREADY_EXISTS");
        }

        const orgResult = await poolClient.query<OrganizationRow>(
          `insert into organizations (
             id, name, brand_id, reseller_id, org_kind, contact_email, principal_user_id
           ) values ($1, $2, $3, $4, 'customer', $5, $6)
           returning ${ORGANIZATION_SELECT}`,
          [
            input.organizationId,
            input.name.trim(),
            input.brandId,
            input.resellerId,
            input.contactEmail,
            input.adminUserId
          ]
        );
        const organization = mapOrganization(orgResult.rows[0]);

        await poolClient.query(
          `insert into organization_memberships (
             id, organization_id, user_id, role, status, can_own_properties
           ) values ($1, $2, $3::uuid, $4, 'active', $5)`,
          [
            input.membershipId,
            input.organizationId,
            input.adminUserId,
            input.adminRole,
            input.canOwnProperties
          ]
        );

        const subscriptionResult = await poolClient.query<SubscriptionRow>(
          `insert into organization_subscriptions (
             id, organization_id, package_id, status, starts_at, updated_by_user_id
           ) values ($1, $2, $3, $4, now(), $5::uuid)
           returning ${SUBSCRIPTION_SELECT}`,
          [
            input.subscriptionId,
            input.organizationId,
            input.packageId,
            subscriptionStatus,
            input.adminUserId
          ]
        );
        const subscription = mapSubscription(subscriptionResult.rows[0]);

        const provisioningRequestId = `prov_pub_${input.organizationId}`;
        await poolClient.query(
          `insert into provisioning_requests (
             id, reseller_id, requested_by_user_id, organization_name, package_id,
             contact_email, admin_role, status, organization_id, source,
             activated_at, activated_by_user_id
           ) values (
             $1, $2, $3::uuid, $4, $5,
             $6, $7, 'activated', $8, 'public_registration',
             now(), $9::uuid
           )
           on conflict (id) do nothing`,
          [
            provisioningRequestId,
            input.resellerId,
            input.adminUserId,
            input.name.trim(),
            input.packageId,
            input.contactEmail,
            input.adminRole,
            input.organizationId,
            input.adminUserId
          ]
        );

        await poolClient.query("commit");

        return {
          organization,
          subscription,
          membershipId: input.membershipId
        };
      } catch (error) {
        try {
          await poolClient.query("rollback");
        } catch {
          // ignore rollback errors
        }
        throw error;
      } finally {
        poolClient.release();
      }
    },

    async getResellerAdminAssignment(
      userId: string,
      resellerId: string
    ): Promise<ResellerAdminAssignment | null> {
      const result = await queryWithColumnFallback<ResellerAdminRow>(
        db,
        `select
           ra.user_id::text as user_id,
           ra.reseller_id,
           r.brand_id,
           u.email,
           ra.status,
           ra.is_principal,
           ra.permissions,
           ra.created_at
         from reseller_admins ra
         join resellers r on r.id = ra.reseller_id
         left join auth.users u on u.id = ra.user_id
         where ra.user_id = $1::uuid
           and ra.reseller_id = $2
         limit 1`,
        `select
           ra.user_id::text as user_id,
           ra.reseller_id,
           r.brand_id,
           u.email,
           ra.status,
           ra.is_principal,
           ra.created_at
         from reseller_admins ra
         join resellers r on r.id = ra.reseller_id
         left join auth.users u on u.id = ra.user_id
         where ra.user_id = $1::uuid
           and ra.reseller_id = $2
         limit 1`,
        [userId, resellerId]
      );
      return result.rows[0] ? mapResellerAdmin(result.rows[0]) : null;
    },

    async listResellerAdmins(resellerId: string): Promise<ResellerAdminAssignment[]> {
      const result = await queryWithColumnFallback<ResellerAdminRow>(
        db,
        `select
           ra.user_id::text as user_id,
           ra.reseller_id,
           r.brand_id,
           u.email,
           ra.status,
           ra.is_principal,
           ra.permissions,
           ra.created_at
         from reseller_admins ra
         join resellers r on r.id = ra.reseller_id
         left join auth.users u on u.id = ra.user_id
         where ra.reseller_id = $1
         order by ra.is_principal desc, u.email asc nulls last, ra.created_at asc`,
        `select
           ra.user_id::text as user_id,
           ra.reseller_id,
           r.brand_id,
           u.email,
           ra.status,
           ra.is_principal,
           ra.created_at
         from reseller_admins ra
         join resellers r on r.id = ra.reseller_id
         left join auth.users u on u.id = ra.user_id
         where ra.reseller_id = $1
         order by ra.is_principal desc, u.email asc nulls last, ra.created_at asc`,
        [resellerId]
      );
      return result.rows.map(mapResellerAdmin);
    },

    async updateResellerAdminPermissions(input: {
      userId: string;
      resellerId: string;
      permissions: import("@hhousing/domain").ResellerAdminPermissions;
    }): Promise<ResellerAdminAssignment> {
      const existing = await this.getResellerAdminAssignment(input.userId, input.resellerId);
      if (!existing || existing.status !== "active") {
        throw new Error("RESELLER_ADMIN_NOT_FOUND");
      }
      if (existing.isPrincipal) {
        throw new Error("RESELLER_PRINCIPAL_PROTECTED");
      }
      await db.query(
        `update reseller_admins
         set permissions = $3::jsonb
         where user_id = $1::uuid
           and reseller_id = $2
           and status = 'active'
           and is_principal = false`,
        [input.userId, input.resellerId, JSON.stringify(input.permissions)]
      );
      const updated = await this.getResellerAdminAssignment(input.userId, input.resellerId);
      if (!updated) {
        throw new Error("RESELLER_ADMIN_NOT_FOUND");
      }
      return updated;
    },

    async revokeResellerAdmin(input: {
      userId: string;
      resellerId: string;
    }): Promise<void> {
      const existing = await this.getResellerAdminAssignment(input.userId, input.resellerId);
      if (!existing || existing.status !== "active") {
        throw new Error("RESELLER_ADMIN_NOT_FOUND");
      }
      if (existing.isPrincipal) {
        throw new Error("RESELLER_PRINCIPAL_PROTECTED");
      }
      const count = await db.query<{ count: string }>(
        `select count(*)::text as count
         from reseller_admins
         where reseller_id = $1
           and status = 'active'`,
        [input.resellerId]
      );
      if (Number(count.rows[0]?.count ?? "0") <= 1) {
        throw new Error("LAST_RESELLER_ADMIN_PROTECTED");
      }
      await db.query(
        `update reseller_admins
         set status = 'inactive'
         where user_id = $1::uuid
           and reseller_id = $2
           and status = 'active'
           and is_principal = false`,
        [input.userId, input.resellerId]
      );
    },

    async findAuthUserIdByEmail(email: string): Promise<string | null> {
      const result = await db.query<{ id: string }>(
        `select id::text as id
         from auth.users
         where lower(email) = lower($1)
         limit 1`,
        [email.trim()]
      );
      return result.rows[0]?.id ?? null;
    },

    async findAuthUserEmailById(userId: string): Promise<string | null> {
      const result = await db.query<{ email: string | null }>(
        `select email from auth.users where id = $1::uuid limit 1`,
        [userId]
      );
      return result.rows[0]?.email ?? null;
    },

    async createResellerAdminInvitation(
      input: CreateResellerAdminInvitationInput
    ): Promise<{ invitation: ResellerAdminInvitation; rawToken: string }> {
      const rawToken = generateInvitationRawToken();
      const tokenHash = hashInvitationToken(rawToken);
      const contactEmail = input.contactEmail.trim().toLowerCase();
      await db.query(
        `update reseller_admin_invitations
         set status = 'revoked',
             revoked_at = now(),
             updated_at = now()
         where reseller_id = $1
           and lower(contact_email) = lower($2)
           and status = 'pending'`,
        [input.resellerId, contactEmail]
      );
      const result = await db.query<ResellerAdminInvitationRow>(
        `insert into reseller_admin_invitations (
           id, reseller_id, brand_id, contact_email, permissions, token_hash,
           expires_at, created_by_user_id
         ) values (
           $1, $2, $3, $4, $5::jsonb, $6, $7::timestamptz, $8::uuid
         )
         returning ${RESELLER_ADMIN_INVITATION_SELECT}`,
        [
          input.id,
          input.resellerId,
          input.brandId,
          contactEmail,
          JSON.stringify(input.permissions),
          tokenHash,
          input.expiresAtIso,
          input.createdByUserId
        ]
      );
      const row = result.rows[0];
      if (!row) {
        throw new Error("RESELLER_ADMIN_INVITATION_INSERT_FAILED");
      }
      return { invitation: mapResellerAdminInvitation(row), rawToken };
    },

    async listResellerAdminInvitations(
      resellerId: string
    ): Promise<ResellerAdminInvitation[]> {
      try {
        const result = await db.query<ResellerAdminInvitationRow>(
          `select ${RESELLER_ADMIN_INVITATION_SELECT}
           from reseller_admin_invitations
           where reseller_id = $1
           order by created_at desc`,
          [resellerId]
        );
        return result.rows.map(mapResellerAdminInvitation);
      } catch (error) {
        if (isUndefinedTableError(error)) {
          return [];
        }
        throw error;
      }
    },

    async getResellerAdminInvitationByTokenHash(
      tokenHash: string
    ): Promise<ResellerAdminInvitation | null> {
      const result = await db.query<ResellerAdminInvitationRow>(
        `select ${RESELLER_ADMIN_INVITATION_SELECT}
         from reseller_admin_invitations
         where token_hash = $1
         limit 1`,
        [tokenHash]
      );
      return result.rows[0] ? mapResellerAdminInvitation(result.rows[0]) : null;
    },

    async revokeResellerAdminInvitation(
      id: string,
      expectedResellerId: string
    ): Promise<ResellerAdminInvitation> {
      const result = await db.query<ResellerAdminInvitationRow>(
        `update reseller_admin_invitations
         set status = 'revoked',
             revoked_at = now(),
             updated_at = now()
         where id = $1
           and reseller_id = $2
           and status = 'pending'
         returning ${RESELLER_ADMIN_INVITATION_SELECT}`,
        [id, expectedResellerId]
      );
      const row = result.rows[0];
      if (!row) {
        throw new Error("RESELLER_ADMIN_INVITATION_NOT_FOUND");
      }
      return mapResellerAdminInvitation(row);
    },

    async acceptResellerAdminInvitation(input: {
      tokenHash: string;
      userId: string;
      expectedBrandId: string;
    }): Promise<ResellerAdminAssignment> {
      if (!("connect" in client) || typeof client.connect !== "function") {
        throw new Error("BRAND_RESELLER_REPOSITORY_REQUIRES_POOL");
      }

      const poolClient = await client.connect();
      let finished = false;
      try {
        await poolClient.query("begin");

        const locked = await poolClient.query<ResellerAdminInvitationRow>(
          `select ${RESELLER_ADMIN_INVITATION_SELECT}
           from reseller_admin_invitations
           where token_hash = $1
           for update`,
          [input.tokenHash]
        );
        const invitationRow = locked.rows[0];
        if (!invitationRow) {
          throw new Error("RESELLER_ADMIN_INVITATION_NOT_FOUND");
        }
        const invitation = mapResellerAdminInvitation(invitationRow);
        if (invitation.brandId !== input.expectedBrandId) {
          throw new Error("RESELLER_ADMIN_INVITATION_BRAND_MISMATCH");
        }
        if (invitation.status !== "pending" || invitation.revokedAtIso) {
          throw new Error("RESELLER_ADMIN_INVITATION_NOT_USABLE");
        }
        if (new Date(invitation.expiresAtIso).getTime() <= Date.now()) {
          await poolClient.query(
            `update reseller_admin_invitations
             set status = 'expired', updated_at = now()
             where id = $1 and status = 'pending'`,
            [invitation.id]
          );
          await poolClient.query("commit");
          finished = true;
          throw new Error("RESELLER_ADMIN_INVITATION_NOT_USABLE");
        }

        const emailResult = await poolClient.query<{ email: string | null }>(
          `select email from auth.users where id = $1::uuid limit 1`,
          [input.userId]
        );
        const email = emailResult.rows[0]?.email ?? null;
        if (!email || email.trim().toLowerCase() !== invitation.contactEmail.trim().toLowerCase()) {
          throw new Error("RESELLER_ADMIN_INVITATION_EMAIL_MISMATCH");
        }

        const reseller = await poolClient.query<{ brand_id: string; status: string }>(
          `select brand_id, status from resellers where id = $1 limit 1`,
          [invitation.resellerId]
        );
        const resellerRow = reseller.rows[0];
        if (!resellerRow || resellerRow.status !== "active") {
          throw new Error("RESELLER_NOT_ACTIVE");
        }
        if (resellerRow.brand_id !== input.expectedBrandId) {
          throw new Error("RESELLER_ADMIN_INVITATION_BRAND_MISMATCH");
        }

        const accepted = await poolClient.query(
          `update reseller_admin_invitations
           set status = 'accepted',
               used_at = now(),
               accepted_user_id = $2::uuid,
               updated_at = now()
           where id = $1
             and status = 'pending'
             and revoked_at is null
           returning id`,
          [invitation.id, input.userId]
        );
        if ((accepted.rowCount ?? 0) !== 1) {
          throw new Error("RESELLER_ADMIN_INVITATION_NOT_USABLE");
        }

        const existing = await poolClient.query<{ status: string }>(
          `select status
           from reseller_admins
           where user_id = $1::uuid
             and reseller_id = $2
           for update`,
          [input.userId, invitation.resellerId]
        );
        if (existing.rows[0]?.status === "active") {
          // Already an administrator: consume the invitation without changing grants.
        } else {
          await poolClient.query(
            `insert into reseller_admins (user_id, reseller_id, status, created_by_user_id, permissions)
             values ($1::uuid, $2, 'active', $3::uuid, $4::jsonb)
             on conflict (user_id, reseller_id) do update set
               status = 'active',
               permissions = excluded.permissions,
               created_by_user_id = coalesce(
                 excluded.created_by_user_id,
                 reseller_admins.created_by_user_id
               )
             where reseller_admins.status <> 'active'`,
            [
              input.userId,
              invitation.resellerId,
              invitation.createdByUserId ?? input.userId,
              JSON.stringify(invitation.permissions)
            ]
          );
        }

        const assignmentResult = await poolClient.query<ResellerAdminRow>(
          `select
             ra.user_id::text as user_id,
             ra.reseller_id,
             r.brand_id,
             u.email,
             ra.status,
             ra.is_principal,
             ra.permissions,
             ra.created_at
           from reseller_admins ra
           join resellers r on r.id = ra.reseller_id
           left join auth.users u on u.id = ra.user_id
           where ra.user_id = $1::uuid
             and ra.reseller_id = $2
           limit 1`,
          [input.userId, invitation.resellerId]
        );
        const assignment = assignmentResult.rows[0]
          ? mapResellerAdmin(assignmentResult.rows[0])
          : null;
        if (!assignment || assignment.status !== "active") {
          throw new Error("RESELLER_ADMIN_NOT_FOUND");
        }

        await poolClient.query("commit");
        finished = true;
        return assignment;
      } catch (error) {
        if (!finished) {
          try {
            await poolClient.query("rollback");
          } catch {
            // ignore rollback errors
          }
        }
        throw error;
      } finally {
        poolClient.release();
      }
    },

    async updateResellerProfile(input: UpdateResellerProfileInput): Promise<Reseller> {
      const existing = await loadReseller(db, input.resellerId);
      if (!existing) {
        throw new Error("RESELLER_NOT_FOUND");
      }
      const mode = input.customerRegistrationMode;
      if (mode && mode !== "public" && mode !== "invitation_only" && mode !== "both") {
        throw new Error("INVALID_REGISTRATION_MODE");
      }
      try {
      await db.query(
        `update resellers set
           display_name = coalesce($2, display_name),
           legal_name = case when $3::boolean then $4 else legal_name end,
           contact_email = case when $5::boolean then $6 else contact_email end,
           contact_phone = case when $7::boolean then $8 else contact_phone end,
           contact_whatsapp = case when $9::boolean then $10 else contact_whatsapp end,
           website_url = case when $11::boolean then $12 else website_url end,
           address = case when $13::boolean then $14 else address end,
           city = case when $15::boolean then $16 else city end,
           country = case when $17::boolean then $18 else country end,
           primary_color = case when $19::boolean then $20 else primary_color end,
           logo_url = case when $21::boolean then $22 else logo_url end,
           logo_dark_url = case when $23::boolean then $24 else logo_dark_url end,
           favicon_url = case when $25::boolean then $26 else favicon_url end,
           support_email = case when $27::boolean then $28 else support_email end,
           support_phone = case when $29::boolean then $30 else support_phone end,
           support_hours = case when $31::boolean then $32 else support_hours end,
           customer_registration_mode = coalesce($33, customer_registration_mode),
           updated_at = now()
         where id = $1`,
        [
          input.resellerId,
          input.displayName?.trim() || null,
          input.legalName !== undefined,
          input.legalName?.trim() || null,
          input.contactEmail !== undefined,
          input.contactEmail?.trim() || null,
          input.contactPhone !== undefined,
          input.contactPhone?.trim() || null,
          input.contactWhatsapp !== undefined,
          input.contactWhatsapp?.trim() || null,
          input.websiteUrl !== undefined,
          input.websiteUrl?.trim() || null,
          input.address !== undefined,
          input.address?.trim() || null,
          input.city !== undefined,
          input.city?.trim() || null,
          input.country !== undefined,
          input.country?.trim() || null,
          input.primaryColor !== undefined,
          input.primaryColor?.trim() || null,
          input.logoUrl !== undefined,
          input.logoUrl?.trim() || null,
          input.logoDarkUrl !== undefined,
          input.logoDarkUrl?.trim() || null,
          input.faviconUrl !== undefined,
          input.faviconUrl?.trim() || null,
          input.supportEmail !== undefined,
          input.supportEmail?.trim() || null,
          input.supportPhone !== undefined,
          input.supportPhone?.trim() || null,
          input.supportHours !== undefined,
          input.supportHours?.trim() || null,
          mode ?? null
        ]
      );
      } catch (error) {
        if (!isUndefinedColumnError(error)) {
          throw error;
        }
        await db.query(
          `update resellers set
             display_name = coalesce($2, display_name),
             customer_registration_mode = coalesce($3, customer_registration_mode),
             updated_at = now()
           where id = $1`,
          [input.resellerId, input.displayName?.trim() || null, mode ?? null]
        );
      }
      const updated = await loadReseller(db, input.resellerId);
      if (!updated) {
        throw new Error("RESELLER_NOT_FOUND");
      }
      return updated;
    },

    async setResellerDefaultPackage(input: {
      resellerId: string;
      packageId: string;
    }): Promise<CommercialPackage> {
      const pkg = await this.getPackageWithEntitlements(input.packageId, input.resellerId);
      if (!pkg || pkg.package.code === "official_core" || pkg.package.status !== "active") {
        throw new Error("COMMERCIAL_PACKAGE_NOT_FOUND");
      }
      await db.query(
        `update commercial_packages
         set is_default = false, updated_at = now()
         where reseller_id = $1
           and is_default = true`,
        [input.resellerId]
      );
      await db.query(
        `update commercial_packages
         set is_default = true, updated_at = now()
         where id = $1
           and reseller_id = $2`,
        [input.packageId, input.resellerId]
      );
      const updated = await this.getPackageWithEntitlements(input.packageId, input.resellerId);
      if (!updated) {
        throw new Error("COMMERCIAL_PACKAGE_NOT_FOUND");
      }
      return updated.package;
    },

    async updatePackage(
      input: UpdateCommercialPackageInput
    ): Promise<CommercialPackageWithEntitlements> {
      const existing = await this.getPackageWithEntitlements(
        input.packageId,
        input.expectedResellerId
      );
      if (!existing || existing.package.code === "official_core") {
        throw new Error("COMMERCIAL_PACKAGE_NOT_FOUND");
      }
      if (input.status === "retired" && existing.package.isDefault) {
        throw new Error("DEFAULT_PACKAGE_CANNOT_BE_RETIRED");
      }
      if (input.isDefault === true && (input.status ?? existing.package.status) !== "active") {
        throw new Error("DEFAULT_PACKAGE_MUST_BE_ACTIVE");
      }
      try {
        await db.query(
          `update commercial_packages set
             name = coalesce($2, name),
             description = case when $3::boolean then $4 else description end,
             status = coalesce($5, status),
             list_price_amount = case when $6::boolean then $7 else list_price_amount end,
             list_price_currency = coalesce($8, list_price_currency),
             billing_period = coalesce($9, billing_period),
             updated_at = now()
           where id = $1
             and reseller_id = $10`,
          [
            input.packageId,
            input.name?.trim() || null,
            input.description !== undefined,
            input.description?.trim() || null,
            input.status ?? null,
            input.listPriceAmount !== undefined,
            input.listPriceAmount ?? null,
            input.listPriceCurrency ?? null,
            input.billingPeriod ?? null,
            input.expectedResellerId
          ]
        );
      } catch (error) {
        if (!isUndefinedColumnError(error)) {
          throw error;
        }
        await db.query(
          `update commercial_packages set
             name = coalesce($2, name),
             description = case when $3::boolean then $4 else description end,
             status = coalesce($5, status),
             updated_at = now()
           where id = $1
             and reseller_id = $6`,
          [
            input.packageId,
            input.name?.trim() || null,
            input.description !== undefined,
            input.description?.trim() || null,
            input.status ?? null,
            input.expectedResellerId
          ]
        );
      }
      if (input.isDefault === true) {
        await this.setResellerDefaultPackage({
          resellerId: input.expectedResellerId,
          packageId: input.packageId
        });
      }
      const updated = await this.getPackageWithEntitlements(
        input.packageId,
        input.expectedResellerId
      );
      if (!updated) {
        throw new Error("COMMERCIAL_PACKAGE_NOT_FOUND");
      }
      return updated;
    },

    async assignCustomerPackage(
      input: AssignCustomerPackageInput
    ): Promise<OrganizationSubscription> {
      const organization = await loadOrganization(db, input.organizationId);
      if (!organization || organization.resellerId !== input.expectedResellerId) {
        throw new Error("CUSTOMER_ORGANIZATION_NOT_FOUND");
      }
      if (organization.orgKind && organization.orgKind !== "customer") {
        throw new Error("OFFICIAL_ORGANIZATION_PROTECTED");
      }
      const pkg = await this.getPackageWithEntitlements(
        input.packageId,
        input.expectedResellerId
      );
      if (!pkg || pkg.package.status !== "active" || pkg.package.code === "official_core") {
        throw new Error("COMMERCIAL_PACKAGE_NOT_FOUND");
      }
      const result = await db.query<SubscriptionRow>(
        `update organization_subscriptions
         set package_id = $2,
             updated_at = now(),
             updated_by_user_id = $3::uuid
         where organization_id = $1
         returning ${SUBSCRIPTION_SELECT}`,
        [input.organizationId, input.packageId, input.updatedByUserId]
      );
      const row = result.rows[0];
      if (!row) {
        throw new Error("ORGANIZATION_SUBSCRIPTION_NOT_FOUND");
      }
      return mapSubscription(row);
    },

    async getResellerCustomerDetail(
      resellerId: string,
      organizationId: string
    ): Promise<ResellerCustomerDetail | null> {
      const organization = await loadOrganization(db, organizationId);
      if (
        !organization
        || organization.resellerId !== resellerId
        || (organization.orgKind && organization.orgKind !== "customer")
      ) {
        return null;
      }
      const usage = await db.query<{
        packageId: string;
        packageCode: string;
        packageName: string;
        subscriptionStatus: OrganizationSubscriptionStatus;
        startsAt: Date | string | null;
        endsAt: Date | string | null;
        updatedAt: Date | string;
        propertyCount: number;
        unitCount: number;
      }>(
        `select
           s.package_id as "packageId",
           p.code as "packageCode",
           p.name as "packageName",
           s.status as "subscriptionStatus",
           s.starts_at as "startsAt",
           s.ends_at as "endsAt",
           s.updated_at as "updatedAt",
           (select count(*)::int from properties pr where pr.organization_id = o.id) as "propertyCount",
           (select count(*)::int from units u
              join properties pr on pr.id = u.property_id
              where pr.organization_id = o.id) as "unitCount"
         from organizations o
         join organization_subscriptions s on s.organization_id = o.id
         join commercial_packages p on p.id = s.package_id
         where o.id = $1
           and o.reseller_id = $2
         limit 1`,
        [organizationId, resellerId]
      );
      const row = usage.rows[0];
      if (!row) {
        return null;
      }
      const contact = await db.query<{
        contact_email: string | null;
        contact_name: string | null;
        source: string | null;
        activated_at: Date | string | null;
      }>(
        `select contact_email, contact_name, source, activated_at
         from provisioning_requests
         where reseller_id = $1
           and organization_id = $2
         order by created_at desc
         limit 1`,
        [resellerId, organizationId]
      );
      const invitation = contact.rows[0]
        ? null
        : (
            await db.query<{
              contact_email: string | null;
              contact_name: string | null;
            }>(
              `select contact_email, contact_name
               from reseller_customer_invitations
               where reseller_id = $1
                 and organization_id = $2
               order by created_at desc
               limit 1`,
              [resellerId, organizationId]
            )
          ).rows[0];
      const principalEmail = organization.principalUserId
        ? await this.findAuthUserEmailById(organization.principalUserId)
        : null;
      return {
        organization: {
          id: organization.id,
          name: organization.name,
          status: organization.status,
          address: organization.address,
          city: organization.city ?? null,
          country: organization.country ?? null,
          contactEmail: organization.contactEmail,
          contactPhone: organization.contactPhone
        },
        packageId: row.packageId,
        packageCode: row.packageCode,
        packageName: row.packageName,
        subscriptionStatus: row.subscriptionStatus,
        subscriptionStartsAtIso: toIsoOrNull(row.startsAt),
        subscriptionEndsAtIso: toIsoOrNull(row.endsAt),
        subscriptionUpdatedAtIso: toIso(row.updatedAt),
        propertyCount: Number(row.propertyCount ?? 0),
        unitCount: Number(row.unitCount ?? 0),
        principalUserId: organization.principalUserId ?? null,
        principalEmail,
        commercialContactEmail:
          contact.rows[0]?.contact_email ?? invitation?.contact_email ?? organization.contactEmail,
        commercialContactName: contact.rows[0]?.contact_name ?? invitation?.contact_name ?? null,
        registrationSource: contact.rows[0]?.source ?? null,
        registeredAtIso: organization.createdAtIso,
        activatedAtIso: toIsoOrNull(contact.rows[0]?.activated_at ?? null)
      };
    },

    async getResellerDashboardStats(resellerId: string): Promise<ResellerDashboardStats> {
      const usage = await this.listResellerCommercialUsage(resellerId);
      const breakdown: Record<OrganizationSubscriptionStatus, number> = {
        pending_activation: 0,
        active: 0,
        past_due: 0,
        suspended: 0,
        cancelled: 0
      };
      for (const row of usage.rows) {
        breakdown[row.subscriptionStatus] += 1;
      }
      const extras = await db.query<{
        pendingInvitations: number;
        pendingProvisioning: number;
        complimentaryOperatingOrgCount: number;
      }>(
        `select
           (select count(*)::int from reseller_customer_invitations
             where reseller_id = $1 and status = 'pending' and expires_at > now()) as "pendingInvitations",
           (select count(*)::int from provisioning_requests
             where reseller_id = $1
               and status in ('requested', 'approved_commercial', 'provisioning')) as "pendingProvisioning",
           (select count(*)::int from organizations
             where reseller_id = $1 and org_kind = 'reseller_operating') as "complimentaryOperatingOrgCount"`,
        [resellerId]
      );
      const growth = await db.query<{ month: string; count: number }>(
        `select to_char(date_trunc('month', o.created_at), 'YYYY-MM') as month,
                count(*)::int as count
         from organizations o
         where o.reseller_id = $1
           and coalesce(o.org_kind, 'customer') = 'customer'
         group by 1
         order by 1 asc`,
        [resellerId]
      );
      return {
        totalCustomers: usage.organizationCount,
        activeCustomers: breakdown.active,
        pendingActivations: breakdown.pending_activation,
        pendingInvitations: extras.rows[0]?.pendingInvitations ?? 0,
        pendingProvisioning: extras.rows[0]?.pendingProvisioning ?? 0,
        propertyCount: usage.propertyCount,
        unitCount: usage.unitCount,
        complimentaryOperatingOrgCount: extras.rows[0]?.complimentaryOperatingOrgCount ?? 0,
        subscriptionBreakdown: breakdown,
        customerGrowth: growth.rows
      };
    },

    async getResellerCommercialReport(
      resellerId: string
    ): Promise<ResellerCommercialReport> {
      const stats = await this.getResellerDashboardStats(resellerId);
      const usage = await this.listResellerCommercialUsage(resellerId);
      const adoption = await db.query<{
        packageId: string;
        packageName: string;
        customerCount: number;
        propertyCount: number;
        unitCount: number;
      }>(
        `select
           p.id as "packageId",
           p.name as "packageName",
           count(o.id)::int as "customerCount",
           coalesce(sum((select count(*) from properties pr where pr.organization_id = o.id)), 0)::int as "propertyCount",
           coalesce(sum((
             select count(*) from units u
             join properties pr on pr.id = u.property_id
             where pr.organization_id = o.id
           )), 0)::int as "unitCount"
         from commercial_packages p
         left join organization_subscriptions s on s.package_id = p.id
         left join organizations o
           on o.id = s.organization_id
          and o.reseller_id = $1
          and coalesce(o.org_kind, 'customer') = 'customer'
         where p.reseller_id = $1
           and p.code <> 'official_core'
         group by p.id, p.name
         order by p.name asc`,
        [resellerId]
      );
      return {
        resellerId,
        generatedAtIso: new Date().toISOString(),
        totalCustomers: stats.totalCustomers,
        billableCustomers: usage.rows.filter((row) =>
          row.subscriptionStatus === "active" || row.subscriptionStatus === "past_due"
        ).length,
        complimentaryOrganizations: stats.complimentaryOperatingOrgCount,
        activeSubscriptions: stats.activeCustomers,
        propertyCount: stats.propertyCount,
        unitCount: stats.unitCount,
        subscriptionDistribution: (
          Object.entries(stats.subscriptionBreakdown) as Array<
            [OrganizationSubscriptionStatus, number]
          >
        ).map(([status, count]) => ({ status, count })),
        packageAdoption: adoption.rows,
        customerGrowth: stats.customerGrowth,
        customers: usage.rows
      };
    },

    async listResellerAuditLogs(input: {
      resellerId: string;
      limit?: number;
      actionKey?: string | null;
    }): Promise<ResellerAuditLogRecord[]> {
      const limit = Math.min(Math.max(input.limit ?? 50, 1), 200);
      const actionKey = input.actionKey?.trim() || null;
      const result = await db.query<{
        id: string;
        actorUserId: string;
        actorEmail: string | null;
        actionKey: string;
        entityType: string;
        entityId: string | null;
        metadata: Record<string, unknown> | null;
        createdAtIso: string;
      }>(
        `select
           pal.id,
           pal.actor_user_id::text as "actorUserId",
           u.email as "actorEmail",
           pal.action_key as "actionKey",
           pal.entity_type as "entityType",
           pal.entity_id as "entityId",
           pal.metadata,
           pal.created_at::text as "createdAtIso"
         from platform_audit_logs pal
         left join auth.users u on u.id = pal.actor_user_id
         where pal.metadata ->> 'resellerId' = $1
           and ($2::text is null or pal.action_key = $2 or pal.action_key like $2 || '.%')
         order by pal.created_at desc
         limit $3`,
        [input.resellerId, actionKey, limit]
      );
      return result.rows.map((row) => ({
        id: row.id,
        actorUserId: row.actorUserId,
        actorEmail: row.actorEmail,
        actionKey: row.actionKey,
        entityType: row.entityType,
        entityId: row.entityId,
        metadata: row.metadata ?? {},
        createdAtIso: row.createdAtIso
      }));
    },

    async getResellerCustomerInvitationById(
      id: string,
      expectedResellerId: string
    ): Promise<ResellerCustomerInvitation | null> {
      const invitation = await loadResellerCustomerInvitation(db, id);
      if (!invitation || invitation.resellerId !== expectedResellerId) {
        return null;
      }
      return invitation;
    },

    async refreshResellerCustomerInvitationToken(input: {
      id: string;
      expectedResellerId: string;
      expiresAtIso: string;
    }): Promise<{ invitation: ResellerCustomerInvitation; rawToken: string }> {
      const existing = await this.getResellerCustomerInvitationById(
        input.id,
        input.expectedResellerId
      );
      if (!existing) {
        throw new Error("RESELLER_CUSTOMER_INVITATION_NOT_FOUND");
      }
      if (existing.status !== "pending") {
        throw new Error("RESELLER_CUSTOMER_INVITATION_NOT_RESENDABLE");
      }
      const rawToken = generateInvitationRawToken();
      const tokenHash = hashInvitationToken(rawToken);
      const result = await db.query<ResellerCustomerInvitationRow>(
        `update reseller_customer_invitations
         set token_hash = $3,
             expires_at = $4::timestamptz,
             updated_at = now()
         where id = $1
           and reseller_id = $2
           and status = 'pending'
         returning ${INVITATION_SELECT}`,
        [input.id, input.expectedResellerId, tokenHash, input.expiresAtIso]
      );
      const row = result.rows[0];
      if (!row) {
        throw new Error("RESELLER_CUSTOMER_INVITATION_NOT_RESENDABLE");
      }
      return { invitation: mapResellerCustomerInvitation(row), rawToken };
    },

    async listResellerCommercialUsage(
      resellerId: string
    ): Promise<ResellerCommercialUsageAggregate> {
      const result = await db.query<UsageRow>(
        `select
           o.id as "organizationId",
           o.name as "organizationName",
           o.status as "organizationStatus",
           s.package_id as "packageId",
           p.code as "packageCode",
           p.name as "packageName",
           s.status as "subscriptionStatus",
           s.starts_at as "subscriptionStartsAt",
           s.ends_at as "subscriptionEndsAt",
           (select count(*)::int from properties pr where pr.organization_id = o.id) as "propertyCount",
           (select count(*)::int from units u
              join properties pr on pr.id = u.property_id
              where pr.organization_id = o.id) as "unitCount"
         from organizations o
         join organization_subscriptions s on s.organization_id = o.id
         join commercial_packages p on p.id = s.package_id
         where o.reseller_id = $1
           and coalesce(o.org_kind, 'customer') = 'customer'
         order by o.name asc`,
        [resellerId]
      );

      const rows: ResellerCommercialUsageRow[] = result.rows.map((row) => ({
        organizationId: row.organizationId,
        organizationName: row.organizationName,
        organizationStatus: row.organizationStatus,
        packageId: row.packageId,
        packageCode: row.packageCode,
        packageName: row.packageName,
        subscriptionStatus: row.subscriptionStatus,
        subscriptionStartsAtIso: toIsoOrNull(row.subscriptionStartsAt),
        subscriptionEndsAtIso: toIsoOrNull(row.subscriptionEndsAt),
        propertyCount: Number(row.propertyCount ?? 0),
        unitCount: Number(row.unitCount ?? 0)
      }));

      return {
        resellerId,
        organizationCount: rows.length,
        propertyCount: rows.reduce((sum, row) => sum + row.propertyCount, 0),
        unitCount: rows.reduce((sum, row) => sum + row.unitCount, 0),
        rows
      };
    }
  };
}

export function createBrandResellerRepositoryFromEnv(
  env: DatabaseEnvSource = process.env
): BrandResellerRepository {
  const envResult = readDatabaseEnv(env);
  if (!envResult.success) {
    throw new Error(envResult.error);
  }
  return createPostgresBrandResellerRepository(
    getSharedPool(envResult.data.connectionString)
  );
}
