import type { ApiResult } from "@hhousing/api-contracts";
import type {
  BrandResellerRepository,
  CommercialPackageWithEntitlements
} from "@hhousing/data-access";
import { isBrandSchemaUnavailable } from "@hhousing/data-access";
import {
  subscriptionAllowsOperatorAccess,
  type CoreModuleKey,
  type Organization,
  type OrganizationSubscription
} from "@hhousing/domain";

export interface OrganizationModuleEntitlementDeps {
  getOrganizationById: (organizationId: string) => Promise<Organization | null>;
  getOrganizationSubscription: (
    organizationId: string
  ) => Promise<OrganizationSubscription | null>;
  getPackageWithEntitlements: (
    packageId: string
  ) => Promise<CommercialPackageWithEntitlements | null>;
}

export function createEntitlementDepsFromBrandRepo(
  brandRepo: BrandResellerRepository
): OrganizationModuleEntitlementDeps {
  return {
    getOrganizationById: (organizationId) => brandRepo.getOrganizationById(organizationId),
    getOrganizationSubscription: (organizationId) =>
      brandRepo.getOrganizationSubscription(organizationId),
    getPackageWithEntitlements: (packageId) => brandRepo.getPackageWithEntitlements(packageId)
  };
}

/**
 * Commercial module entitlement gate (NHO-14).
 *
 * - Haraka-direct (reseller_id null): allow all Core modules.
 * - Reseller org: require subscription allowing operator access + package module enabled.
 * - Never grants org RBAC / team-function permissions.
 */
export async function assertOrganizationModuleEntitled(
  organizationId: string,
  moduleKey: CoreModuleKey,
  deps: OrganizationModuleEntitlementDeps
): Promise<ApiResult<true>> {
  let organization: Organization | null;
  try {
    organization = await deps.getOrganizationById(organizationId);
  } catch (error) {
    if (isBrandSchemaUnavailable(error)) {
      // Pre-0080: treat as Haraka-direct (all Core modules).
      return { success: true, data: true };
    }
    throw error;
  }

  if (!organization) {
    return {
      success: false,
      code: "NOT_FOUND",
      error: "Organization not found"
    };
  }

  if (organization.orgKind === "platform_operating") {
    return { success: true, data: true };
  }

  const resellerId = organization.resellerId;
  if (resellerId == null || resellerId === "") {
    return { success: true, data: true };
  }

  let subscription: OrganizationSubscription | null;
  try {
    subscription = await deps.getOrganizationSubscription(organizationId);
  } catch (error) {
    if (isBrandSchemaUnavailable(error)) {
      return { success: true, data: true };
    }
    throw error;
  }

  if (!subscriptionAllowsOperatorAccess(subscription?.status ?? null)) {
    return {
      success: false,
      code: "FEATURE_DISABLED",
      error: "Commercial subscription does not allow operator access"
    };
  }

  if (!subscription) {
    return {
      success: false,
      code: "FEATURE_DISABLED",
      error: "Commercial subscription required"
    };
  }

  let pkg: CommercialPackageWithEntitlements | null;
  try {
    pkg = await deps.getPackageWithEntitlements(subscription.packageId);
  } catch (error) {
    if (isBrandSchemaUnavailable(error)) {
      return { success: true, data: true };
    }
    throw error;
  }

  if (!pkg) {
    return {
      success: false,
      code: "FEATURE_DISABLED",
      error: "Commercial package not found"
    };
  }

  const entitlement = pkg.entitlements.find((row) => row.moduleKey === moduleKey);
  if (!entitlement || !entitlement.enabled) {
    return {
      success: false,
      code: "FEATURE_DISABLED",
      error: `Module not entitled: ${moduleKey}`
    };
  }

  return { success: true, data: true };
}
