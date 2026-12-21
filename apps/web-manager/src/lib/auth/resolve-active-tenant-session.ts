import type { ApiResult, MembershipAuthSession } from "@hhousing/api-contracts";
import type { Organization, OrganizationMembership, Tenant } from "@hhousing/domain";
import {
  createAuthRepositoryFromEnv,
  createOrganizationPropertyUnitRepositoryFromEnv,
  createPlatformAdminRepositoryFromEnv,
  createTenantLeaseRepositoryFromEnv
} from "@hhousing/data-access";
import { resolveBrandForHostname } from "../brand/resolve-request-brand";
import { readHostnameFromRequest } from "../maintenance/read-maintenance-edge";

export type TenantSession = MembershipAuthSession & { role: "tenant" };

export type ResolveActiveTenantSessionDeps = {
  isUserSuspended: (userId: string) => Promise<boolean>;
  resolveRequestBrandId: (request: Request) => Promise<string | null>;
  listMembershipsByUserId: (userId: string) => Promise<OrganizationMembership[]>;
  getTenantByAuthUserIdAndOrganization: (
    userId: string,
    organizationId: string
  ) => Promise<Tenant | null>;
  getOrganizationById: (organizationId: string) => Promise<Organization | null>;
  getCurrentLeaseByTenantAuthUserId?: (
    userId: string,
    organizationId: string
  ) => Promise<unknown | null>;
};

function organizationBrandId(organization: Organization): string {
  return organization.brandId && organization.brandId !== ""
    ? organization.brandId
    : "brand_haraka";
}

export function selectActiveTenantMembership(
  memberships: OrganizationMembership[],
  tenant: Tenant | null,
  allowPendingDeletion = false
): OrganizationMembership | null {
  const eligible = memberships.filter((membership) => {
    if (membership.role !== "tenant") {
      return false;
    }
    if (membership.status === "active") {
      return true;
    }
    return allowPendingDeletion && membership.status === "inactive";
  });
  if (!tenant) {
    return null;
  }
  return eligible.find((membership) => membership.organizationId === tenant.organizationId) ?? null;
}

function isEligibleTenantMembership(
  membership: OrganizationMembership,
  allowPendingDeletion: boolean
): boolean {
  if (membership.role !== "tenant") {
    return false;
  }
  if (membership.status === "active") {
    return true;
  }
  return allowPendingDeletion && membership.status === "inactive";
}

async function createDefaultDeps(): Promise<ResolveActiveTenantSessionDeps | ApiResult<never>> {
  const orgRepoResult = createOrganizationPropertyUnitRepositoryFromEnv(process.env);
  if (!orgRepoResult.success) {
    return {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to resolve tenant account access"
    };
  }

  const tenantRepo = createTenantLeaseRepositoryFromEnv(process.env);
  const authRepo = createAuthRepositoryFromEnv(process.env);
  const platformRepo = createPlatformAdminRepositoryFromEnv(process.env);

  return {
    isUserSuspended: (userId) => platformRepo.isUserSuspended(userId),
    resolveRequestBrandId: async (request) => {
      const brandResolution = await resolveBrandForHostname(readHostnameFromRequest(request));
      return brandResolution.success ? brandResolution.brand.id : null;
    },
    listMembershipsByUserId: (userId) => authRepo.listMembershipsByUserId(userId),
    getTenantByAuthUserIdAndOrganization: (userId, organizationId) =>
      tenantRepo.getTenantByAuthUserIdAndOrganization(userId, organizationId),
    getOrganizationById: (organizationId) => orgRepoResult.data.getOrganizationById(organizationId),
    getCurrentLeaseByTenantAuthUserId: (userId, organizationId) =>
      tenantRepo.getCurrentLeaseByTenantAuthUserId(userId, organizationId)
  };
}

export async function resolveActiveTenantSession(input: {
  userId: string;
  request: Request;
  allowPendingDeletion?: boolean;
  preferredOrganizationId?: string;
  deps?: ResolveActiveTenantSessionDeps;
}): Promise<ApiResult<TenantSession>> {
  const depsOrError = input.deps ?? await createDefaultDeps();
  if ("success" in depsOrError) {
    return depsOrError;
  }
  const deps = depsOrError;

  if (await deps.isUserSuspended(input.userId)) {
    return {
      success: false,
      code: "FORBIDDEN",
      error: "This account has been suspended"
    };
  }

  const requestBrandId = await deps.resolveRequestBrandId(input.request);
  if (!requestBrandId) {
    return {
      success: false,
      code: "FORBIDDEN",
      error: "Request host is not allowlisted for tenant access"
    };
  }

  const memberships = await deps.listMembershipsByUserId(input.userId);
  const tenantMemberships = memberships.filter((membership) =>
    isEligibleTenantMembership(membership, Boolean(input.allowPendingDeletion))
  );

  if (tenantMemberships.length === 0) {
    return {
      success: false,
      code: "FORBIDDEN",
      error: "Account activated, but this user is not linked to a tenant invitation yet"
    };
  }

  const candidates: Array<{
    membership: OrganizationMembership;
    tenant: Tenant;
  }> = [];

  for (const membership of tenantMemberships) {
    if (
      input.preferredOrganizationId
      && membership.organizationId !== input.preferredOrganizationId
    ) {
      continue;
    }

    const tenant = await deps.getTenantByAuthUserIdAndOrganization(
      input.userId,
      membership.organizationId
    );
    if (!tenant) {
      continue;
    }

    const organization = await deps.getOrganizationById(membership.organizationId);
    if (!organization || organization.status !== "active") {
      continue;
    }
    if (organizationBrandId(organization) !== requestBrandId) {
      continue;
    }
    if (tenant.accountStatus === "deleted") {
      continue;
    }

    const isPendingDeletion =
      tenant.accountStatus === "pending_deletion" || membership.status === "inactive";
    if (isPendingDeletion && !input.allowPendingDeletion) {
      continue;
    }

    candidates.push({ membership, tenant });
  }

  if (candidates.length === 0) {
    const preferredMembership = input.preferredOrganizationId
      ? tenantMemberships.find((membership) => membership.organizationId === input.preferredOrganizationId)
      : tenantMemberships[0];
    if (preferredMembership) {
      const tenant = await deps.getTenantByAuthUserIdAndOrganization(
        input.userId,
        preferredMembership.organizationId
      );
      const organization = await deps.getOrganizationById(preferredMembership.organizationId);
      if (organization && organization.status !== "active") {
        return {
          success: false,
          code: "FORBIDDEN",
          error: "This organization is not available"
        };
      }
      if (organization && organizationBrandId(organization) !== requestBrandId) {
        return {
          success: false,
          code: "FORBIDDEN",
          error: "This tenant account is not available on the current brand"
        };
      }
      if (tenant?.accountStatus === "deleted") {
        return {
          success: false,
          code: "FORBIDDEN",
          error: "This account has been deleted"
        };
      }
      const pending =
        tenant?.accountStatus === "pending_deletion" || preferredMembership.status === "inactive";
      if (pending && !input.allowPendingDeletion) {
        return {
          success: false,
          code: "ACCOUNT_PENDING_DELETION",
          error: "Account deletion is pending. Cancel deletion to continue using the app."
        };
      }
    }

    return {
      success: false,
      code: "FORBIDDEN",
      error: "Account activated, but this user is not linked to a tenant invitation yet"
    };
  }

  let selected = candidates[0];
  if (candidates.length > 1) {
    const withLease = [];
    for (const candidate of candidates) {
      const lease = deps.getCurrentLeaseByTenantAuthUserId
        ? await deps.getCurrentLeaseByTenantAuthUserId(input.userId, candidate.membership.organizationId)
        : null;
      if (lease) {
        withLease.push(candidate);
      }
    }
    if (withLease.length === 1) {
      selected = withLease[0];
    } else {
      return {
        success: false,
        code: "FORBIDDEN",
        error: "Tenant organization could not be resolved uniquely"
      };
    }
  }

  return {
    success: true,
    data: {
      userId: input.userId,
      role: "tenant",
      organizationId: selected.membership.organizationId,
      capabilities: selected.membership.capabilities,
      memberships: tenantMemberships.filter((membership) =>
        membership.status === "active"
        || (Boolean(input.allowPendingDeletion) && membership.status === "inactive")
      )
    }
  };
}
