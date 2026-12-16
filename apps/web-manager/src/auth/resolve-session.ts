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
import { readSelectedOrganizationId } from "../lib/brand/organization-cookie";
import { selectBrandScopedMembership } from "../lib/brand/select-brand-membership";
import { readWorkspaceMode } from "../lib/auth/workspace-mode";

/**
 * Resolve AuthSession for an authenticated Supabase user id.
 * Handles platform admins, reseller admins, marketplace seekers,
 * brand-scoped memberships, subscription gates, and selected-org cookie.
 * Request-scoped via React cache so layout/page/API helpers share one resolution.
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

    if (isPlatformAdmin) {
      const session: PlatformAdminAuthSession = {
        userId,
        role: "platform_admin",
        organizationId: null,
        capabilities: { canOwnProperties: false },
        memberships: []
      };
      return session;
    }

    const brandResolution = await getRequestBrandResolution();
    // repository_unavailable → skip brand filter (pre-0080 interim).
    // host_not_allowed / inactive → sentinel that matches no org brandId.
    const brandFilterId =
      brandResolution.success
        ? brandResolution.brand.id
        : brandResolution.code === "repository_unavailable"
          ? null
          : "__host_not_allowlisted__";

    let preferOperatorWorkspace = false;
    const cookieStoreForWorkspace = await cookies();
    const workspaceMode = readWorkspaceMode(cookieStoreForWorkspace);

    try {
      const brandRepo = createBrandResellerRepositoryFromEnv(process.env);
      const resellerAdmin = await brandRepo.isActiveResellerAdmin(userId);
      if (resellerAdmin) {
        const brandOk =
          (!brandResolution.success && brandResolution.code === "repository_unavailable")
          || (brandResolution.success && brandResolution.brand.id === resellerAdmin.brandId);
        if (brandOk && workspaceMode !== "operator") {
          const session: ResellerAdminAuthSession = {
            userId,
            role: "reseller_admin",
            organizationId: null,
            resellerId: resellerAdmin.resellerId,
            brandId: resellerAdmin.brandId,
            capabilities: { canOwnProperties: false },
            memberships: []
          };
          return session;
        }
        if (brandOk && workspaceMode === "operator") {
          preferOperatorWorkspace = true;
        }
      }
    } catch {
      // Reseller tables missing or lookup failed — continue to memberships.
    }

    const authRepo = createAuthRepositoryFromEnv(process.env);
    const memberships = await authRepo.listMembershipsByUserId(userId);

    if (memberships.length > 0) {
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
        const session: MembershipAuthSession = {
          userId,
          role: selection.primary.role,
          organizationId: selection.primary.organizationId,
          capabilities: selection.primary.capabilities,
          memberships: selection.usable
        };
        return session;
      }

      if (preferOperatorWorkspace && selection.usable.length === 0) {
        try {
          const brandRepo = createBrandResellerRepositoryFromEnv(process.env);
          const resellerAdmin = await brandRepo.isActiveResellerAdmin(userId);
          if (resellerAdmin) {
            const brandOk =
              (!brandResolution.success && brandResolution.code === "repository_unavailable")
              || (brandResolution.success && brandResolution.brand.id === resellerAdmin.brandId);
            if (brandOk) {
              const session: ResellerAdminAuthSession = {
                userId,
                role: "reseller_admin",
                organizationId: null,
                resellerId: resellerAdmin.resellerId,
                brandId: resellerAdmin.brandId,
                capabilities: { canOwnProperties: false },
                memberships: []
              };
              return session;
            }
          }
        } catch {
          // fall through
        }
      }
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
