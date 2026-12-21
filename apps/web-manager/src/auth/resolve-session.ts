import { cache } from "react";
import { cookies } from "next/headers";
import {
  createAuthRepositoryFromEnv,
  createBrandResellerRepositoryFromEnv,
  createMarketplaceRepositoryFromEnv,
  createOrganizationPropertyUnitRepositoryFromEnv,
  createPlatformAdminRepositoryFromEnv
} from "@hhousing/data-access";
import type {
  AuthSession,
  MarketplaceAuthSession,
  MembershipAuthSession,
  PlatformAdminAuthSession,
  ResellerAdminAuthSession
} from "@hhousing/api-contracts";
import type { Organization, OrganizationSubscription } from "@hhousing/domain";
import { getRequestBrandResolution } from "../lib/brand/resolve-request-brand";
import { requestBrandIdForAuthorization } from "../lib/brand/request-brand-filter";
import { readSelectedOrganizationId } from "../lib/brand/organization-cookie";
import { selectBrandScopedMembership } from "../lib/brand/select-brand-membership";
import { readRequestPathname } from "../lib/auth/request-path";
import {
  readWorkspaceMode,
  workspaceKindFromPath,
  type WorkspaceKind
} from "../lib/auth/workspace-mode";

async function resolveOperatorSession(
  userId: string,
  brandFilterId: string | null
): Promise<MembershipAuthSession | null> {
  const authRepo = createAuthRepositoryFromEnv(process.env);
  const memberships = await authRepo.listMembershipsByUserId(userId);
  if (memberships.length === 0) {
    return null;
  }

  const orgRepoResult = createOrganizationPropertyUnitRepositoryFromEnv(process.env);
  const organizationsById = new Map<string, Organization | null>();
  const subscriptionsByOrgId = new Map<string, OrganizationSubscription | null>();

  if (orgRepoResult.success) {
    await Promise.all(
      memberships.map(async (membership) => {
        try {
          const organization = await orgRepoResult.data.getOrganizationById(
            membership.organizationId
          );
          organizationsById.set(membership.organizationId, organization);
        } catch {
          organizationsById.set(membership.organizationId, null);
        }
      })
    );

    const resellerOrgIds = [...organizationsById.entries()]
      .filter(([, org]) => org?.resellerId != null && org.resellerId !== "")
      .map(([orgId]) => orgId);

    if (resellerOrgIds.length > 0) {
      try {
        const brandRepo = createBrandResellerRepositoryFromEnv(process.env);
        await Promise.all(
          resellerOrgIds.map(async (orgId) => {
            try {
              const subscription = await brandRepo.getOrganizationSubscription(orgId);
              subscriptionsByOrgId.set(orgId, subscription);
            } catch {
              subscriptionsByOrgId.set(orgId, null);
            }
          })
        );
      } catch {
        for (const orgId of resellerOrgIds) {
          subscriptionsByOrgId.set(orgId, null);
        }
      }
    }
  }

  const cookieStore = await cookies();
  const selectedOrganizationId = readSelectedOrganizationId(cookieStore);
  const selection = selectBrandScopedMembership({
    memberships,
    organizationsById,
    requestBrandId: brandFilterId,
    selectedOrganizationId,
    subscriptionsByOrgId
  });

  if (selection.primary && selection.primary.role !== "platform_admin") {
    return {
      userId,
      role: selection.primary.role,
      organizationId: selection.primary.organizationId,
      capabilities: selection.primary.capabilities,
      memberships: selection.usable
    };
  }

  return null;
}

async function resolveResellerSession(
  userId: string
): Promise<ResellerAdminAuthSession | null> {
  const brandResolution = await getRequestBrandResolution();
  const brandFilterId = requestBrandIdForAuthorization(brandResolution);
  try {
    const brandRepo = createBrandResellerRepositoryFromEnv(process.env);
    const resellerAdmin = await brandRepo.isActiveResellerAdmin(userId, brandFilterId);
    if (!resellerAdmin) {
      return null;
    }
    const brandOk = brandResolution.success && brandResolution.brand.id === resellerAdmin.brandId;
    if (!brandOk) {
      return null;
    }
    return {
      userId,
      role: "reseller_admin",
      organizationId: null,
      resellerId: resellerAdmin.resellerId,
      brandId: resellerAdmin.brandId,
      capabilities: { canOwnProperties: false },
      memberships: []
    };
  } catch {
    return null;
  }
}

function platformSession(userId: string): PlatformAdminAuthSession {
  return {
    userId,
    role: "platform_admin",
    organizationId: null,
    capabilities: { canOwnProperties: false },
    memberships: []
  };
}

/**
 * Resolve AuthSession for an authenticated Supabase user id.
 * Workspace cookies are selection hints only. The request path independently
 * validates the assignment required for that surface.
 */
export const resolveAuthSessionForUserId = cache(async function resolveAuthSessionForUserId(
  userId: string
): Promise<AuthSession | null> {
  try {
    const platformRepo = createPlatformAdminRepositoryFromEnv(process.env);

    const [suspended, isPlatformAdmin] = await Promise.all([
      platformRepo.isUserSuspended(userId),
      platformRepo.isActivePlatformAdmin(userId)
    ]);

    if (suspended) {
      return null;
    }

    const pathname = await readRequestPathname();
    const cookieStore = await cookies();
    const cookieHint = readWorkspaceMode(cookieStore);
    const requested: WorkspaceKind | null = workspaceKindFromPath(pathname) ?? cookieHint;

    const brandResolution = await getRequestBrandResolution();
    const brandFilterId = requestBrandIdForAuthorization(brandResolution);

    if (requested === "platform") {
      if (isPlatformAdmin) {
        return platformSession(userId);
      }
    }

    if (requested === "reseller") {
      const resellerSession = await resolveResellerSession(userId);
      if (resellerSession) {
        return resellerSession;
      }
    }

    if (requested === "operator" || requested === "owner" || requested === null) {
      const operatorSession = await resolveOperatorSession(userId, brandFilterId);
      if (operatorSession) {
        return operatorSession;
      }
    }

    if (isPlatformAdmin && requested !== "reseller" && requested !== "operator") {
      return platformSession(userId);
    }

    const resellerSession = await resolveResellerSession(userId);
    if (resellerSession) {
      return resellerSession;
    }

    if (isPlatformAdmin) {
      return platformSession(userId);
    }

    const marketplaceRepo = createMarketplaceRepositoryFromEnv(process.env);
    const marketplaceProfile = await marketplaceRepo.getProfileByUserId(userId);
    if (marketplaceProfile) {
      const session: MarketplaceAuthSession = {
        userId,
        role: "marketplace_user",
        organizationId: null,
        capabilities: { canOwnProperties: false },
        memberships: []
      };
      return session;
    }

    return null;
  } catch (error) {
    console.error("Failed to resolve auth session for user", error);
    return null;
  }
});
