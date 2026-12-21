import { createHash, randomBytes } from "node:crypto";
import { type Pool, type PoolClient, type QueryResultRow } from "pg";
import {
  CORE_MODULE_KEYS,
  canTransitionSubscriptionStatus,
  initialCommercialSubscriptionStatus,
  type Brand,
  type BrandHost,
  type BrandHostEnvironment,
  type BrandStatus,
  type CommercialPackage,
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
  type ResellerCustomerInvitation
} from "@hhousing/domain";
import { getSharedPool } from "../pg-pool";
import { readDatabaseEnv, type DatabaseEnvSource } from "../database/database-env";
import type {
  ActiveResellerAdminRecord,
  AcceptResellerCustomerInvitationInput,
  AcceptResellerCustomerInvitationResult,
  BrandResellerRepository,
  CommercialPackageWithEntitlements,
  CreateCommercialPackageInput,
  CreateProvisioningRequestInput,
  CreatePublicResellerOrganizationInput,
  CreatePublicResellerOrganizationResult,
  CreateResellerCustomerInvitationInput,
  FulfillProvisioningRequestInput,
  FulfillProvisioningRequestResult,
  GrantResellerAdminInput,
  ListProvisioningRequestsInput,
  ResellerCommercialUsageAggregate,
  ResellerCommercialUsageRow,
  UpdatePackageEntitlementsInput,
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
  propertyCount: number;
  unitCount: number;
}

const BRAND_SELECT = `
  id, slug, display_name, primary_color, logo_url, logo_dark_url, favicon_url,
  support_email, tawk_property_id, tawk_widget_id, resend_from_name, resend_from_email,
  app_base_url, primary_reseller_id, status, created_at, updated_at
`;

const RESELLER_SELECT = `
  id, slug, display_name, brand_id, status, customer_registration_mode, created_at, updated_at
`;

const PACKAGE_SELECT = `
  id, reseller_id, code, name, description, status, is_default, created_at, updated_at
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
    createdAtIso: toIso(row.created_at),
    updatedAtIso: toIso(row.updated_at)
  };
}

function mapPackage(row: PackageRow): CommercialPackage {
  return {
    id: row.id,
    resellerId: row.reseller_id,
    code: row.code,
    name: row.name,
    description: row.description,
    status: row.status,
    isDefault: row.is_default ?? false,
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
  const result = await client.query<ResellerRow>(
    `select ${RESELLER_SELECT}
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
      const defaultResult = await db.query<PackageRow>(
        `select ${PACKAGE_SELECT}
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
      const result = await db.query<PackageRow>(
        `select ${PACKAGE_SELECT}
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
      const pkgResult = await db.query<PackageRow>(
        `select ${PACKAGE_SELECT}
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

      const insertPkg = await db.query<PackageRow>(
        `insert into commercial_packages (
           id, reseller_id, code, name, description, status
         ) values ($1, $2, $3, $4, $5, 'active')
         returning ${PACKAGE_SELECT}`,
        [
          input.id,
          input.resellerId,
          code,
          input.name.trim(),
          input.description?.trim() || null
        ]
      );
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

        const pkgResult = await poolClient.query<PackageRow>(
          `select ${PACKAGE_SELECT}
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

        const pkgResult = await poolClient.query<PackageRow>(
          `select ${PACKAGE_SELECT}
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
