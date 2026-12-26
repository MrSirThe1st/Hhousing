export type BrandStatus = "active" | "inactive";

export type BrandHostEnvironment = "production" | "preview" | "development";

export type ResellerStatus = "active" | "suspended";

export type ResellerAdminStatus = "active" | "inactive";

export type ResellerAdminPermission =
  | "commercial"
  | "customers"
  | "packages"
  | "reports"
  | "settings"
  | "admins";

export const RESELLER_ADMIN_PERMISSIONS: readonly ResellerAdminPermission[] = [
  "commercial",
  "customers",
  "packages",
  "reports",
  "settings",
  "admins"
] as const;

export type ResellerAdminPermissions = Record<ResellerAdminPermission, boolean>;

export const FULL_RESELLER_ADMIN_PERMISSIONS: ResellerAdminPermissions = {
  commercial: true,
  customers: true,
  packages: true,
  reports: true,
  settings: true,
  admins: true
};

export const DEFAULT_RESELLER_ADMIN_PERMISSIONS: ResellerAdminPermissions = {
  commercial: true,
  customers: true,
  packages: true,
  reports: true,
  settings: false,
  admins: false
};

export function normalizeResellerAdminPermissions(
  value: unknown
): ResellerAdminPermissions {
  const source =
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    commercial: source.commercial === true,
    customers: source.customers === true,
    packages: source.packages === true,
    reports: source.reports === true,
    settings: source.settings === true,
    admins: source.admins === true
  };
}

export function resellerAdminHasPermission(input: {
  isPrincipal: boolean;
  permissions: ResellerAdminPermissions;
  permission: ResellerAdminPermission;
}): boolean {
  if (input.isPrincipal) {
    return true;
  }
  return input.permissions[input.permission] === true;
}

export type CommercialPackageStatus = "active" | "retired";

export type CommercialPackageBillingPeriod = "monthly" | "yearly";

export type CoreModuleKey =
  | "portfolio"
  | "occupants"
  | "leases"
  | "billing"
  | "maintenance"
  | "documents"
  | "tasks_comms"
  | "analytics_owner";

export const CORE_MODULE_KEYS: readonly CoreModuleKey[] = [
  "portfolio",
  "occupants",
  "leases",
  "billing",
  "maintenance",
  "documents",
  "tasks_comms",
  "analytics_owner"
] as const;

export type OrganizationSubscriptionStatus =
  | "pending_activation"
  | "active"
  | "past_due"
  | "suspended"
  | "cancelled";

export type ProvisioningRequestStatus =
  | "requested"
  | "approved_commercial"
  | "provisioning"
  | "activated"
  | "rejected"
  | "cancelled";

export type ProvisioningAdminRole = "operator";

export type CustomerRegistrationMode = "public" | "invitation_only" | "both";

export type ResellerCustomerInvitationStatus =
  | "pending"
  | "accepted"
  | "expired"
  | "revoked";

export type ProvisioningRequestSource = "manual" | "invite" | "public_registration";

export interface Brand {
  id: string;
  slug: string;
  displayName: string;
  primaryColor: string;
  logoUrl: string | null;
  logoDarkUrl: string | null;
  faviconUrl: string | null;
  supportEmail: string | null;
  tawkPropertyId: string | null;
  tawkWidgetId: string | null;
  resendFromName: string | null;
  resendFromEmail: string | null;
  appBaseUrl: string | null;
  primaryResellerId: string | null;
  status: BrandStatus;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface BrandHost {
  id: string;
  brandId: string;
  hostname: string;
  environment: BrandHostEnvironment;
  isPrimary: boolean;
  resellerId: string | null;
  createdAtIso: string;
}

export interface Reseller {
  id: string;
  slug: string;
  displayName: string;
  brandId: string;
  status: ResellerStatus;
  customerRegistrationMode: CustomerRegistrationMode;
  legalName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  contactWhatsapp: string | null;
  websiteUrl: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  primaryColor: string | null;
  logoUrl: string | null;
  logoDarkUrl: string | null;
  faviconUrl: string | null;
  supportEmail: string | null;
  supportPhone: string | null;
  supportHours: string | null;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ResellerAdminAssignment {
  userId: string;
  resellerId: string;
  brandId: string;
  email: string | null;
  status: ResellerAdminStatus;
  isPrincipal: boolean;
  permissions: ResellerAdminPermissions;
  createdAtIso: string;
}

export interface ResellerAdminInvitation {
  id: string;
  resellerId: string;
  brandId: string;
  contactEmail: string;
  permissions: ResellerAdminPermissions;
  expiresAtIso: string;
  usedAtIso: string | null;
  revokedAtIso: string | null;
  status: ResellerCustomerInvitationStatus;
  createdByUserId: string | null;
  acceptedUserId: string | null;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface CommercialPackage {
  id: string;
  resellerId: string | null;
  code: string;
  name: string;
  description: string | null;
  status: CommercialPackageStatus;
  isDefault: boolean;
  listPriceAmount: number | null;
  listPriceCurrency: "USD" | "CDF";
  billingPeriod: CommercialPackageBillingPeriod;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ResellerCustomerInvitation {
  id: string;
  resellerId: string;
  brandId: string;
  packageId: string;
  organizationName: string;
  contactEmail: string;
  contactName: string | null;
  adminRole: ProvisioningAdminRole;
  expiresAtIso: string;
  usedAtIso: string | null;
  revokedAtIso: string | null;
  status: ResellerCustomerInvitationStatus;
  organizationId: string | null;
  provisioningRequestId: string | null;
  createdByUserId: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface PackageEntitlement {
  packageId: string;
  moduleKey: CoreModuleKey;
  enabled: boolean;
}

export interface OrganizationSubscription {
  id: string;
  organizationId: string;
  packageId: string;
  status: OrganizationSubscriptionStatus;
  startsAtIso: string | null;
  endsAtIso: string | null;
  updatedAtIso: string;
  updatedByUserId: string | null;
  createdAtIso: string;
}

export interface ProvisioningRequest {
  id: string;
  resellerId: string;
  requestedByUserId: string;
  organizationName: string;
  packageId: string;
  contactEmail: string;
  contactName: string | null;
  adminRole: ProvisioningAdminRole;
  notes: string | null;
  status: ProvisioningRequestStatus;
  organizationId: string | null;
  idempotencyKey: string | null;
  createdAtIso: string;
  updatedAtIso: string;
  activatedAtIso: string | null;
  activatedByUserId: string | null;
}

/** Commercial subscription statuses that allow operator dashboard access. */
export const SUBSCRIPTION_STATUSES_ALLOWING_OPERATOR_ACCESS: ReadonlySet<OrganizationSubscriptionStatus> =
  new Set(["active", "past_due"]);

export function subscriptionAllowsOperatorAccess(
  status: OrganizationSubscriptionStatus | null | undefined
): boolean {
  if (status == null) {
    // Haraka-direct orgs have no reseller subscription row.
    return true;
  }
  return SUBSCRIPTION_STATUSES_ALLOWING_OPERATOR_ACCESS.has(status);
}

export function subscriptionShowsPastDueBanner(
  status: OrganizationSubscriptionStatus | null | undefined
): boolean {
  return status === "past_due";
}

/**
 * Distinguishes provisioning stages (ADR 4B-5):
 * - account registration: auth user exists
 * - workspace provisioning: organization + membership created
 * - commercial access grant: organization_subscriptions row (package modules)
 * - payment settlement: outside this table (SaaS/manual billing — never implied here)
 *
 * `active` here means commercial package modules are granted, not that money was collected.
 * Public self-serve may only grant the reseller's explicit default (pilot) package.
 * Invite accept grants the package the reseller selected (reseller-activated commercial access).
 */
export type ProvisioningSubscriptionSource = "public_registration" | "invite";

export function initialCommercialSubscriptionStatus(input: {
  source: ProvisioningSubscriptionSource;
  packageStatus: string;
  packageIsDefault: boolean;
}): OrganizationSubscriptionStatus {
  if (input.packageStatus !== "active") {
    throw new Error("COMMERCIAL_PACKAGE_NOT_ACTIVE");
  }
  if (input.source === "public_registration" && !input.packageIsDefault) {
    throw new Error("PUBLIC_REGISTRATION_REQUIRES_DEFAULT_PACKAGE");
  }
  // Reseller-activated (invite) or default-pilot public grant — not payment confirmation.
  return "active";
}
