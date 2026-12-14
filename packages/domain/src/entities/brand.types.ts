export type BrandStatus = "active" | "inactive";

export type BrandHostEnvironment = "production" | "preview" | "development";

export type ResellerStatus = "active" | "suspended";

export type ResellerAdminStatus = "active" | "inactive";

export type CommercialPackageStatus = "active" | "retired";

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

export type ProvisioningAdminRole = "property_manager" | "landlord";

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
  createdAtIso: string;
}

export interface Reseller {
  id: string;
  slug: string;
  displayName: string;
  brandId: string;
  status: ResellerStatus;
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
