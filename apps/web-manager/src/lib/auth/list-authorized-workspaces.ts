import {
  createAuthRepositoryFromEnv,
  createBrandResellerRepositoryFromEnv,
  createOrganizationPropertyUnitRepositoryFromEnv,
  createOwnerPortalAccessRepositoryFromEnv,
  createPlatformAdminRepositoryFromEnv
} from "@hhousing/data-access";
import type { Organization, OrganizationSubscription } from "@hhousing/domain";
import { cookies } from "next/headers";
import { getRequestBrandResolution } from "../brand/resolve-request-brand";
import { requestBrandIdForAuthorization } from "../brand/request-brand-filter";
import { readSelectedOrganizationId } from "../brand/organization-cookie";
import { selectBrandScopedMembership } from "../brand/select-brand-membership";
import { workspaceHomePath, type WorkspaceKind } from "./workspace-mode";

export type AuthorizedWorkspace = {
  kind: WorkspaceKind;
  href: string;
  label: string;
};

export async function listAuthorizedWorkspaces(userId: string): Promise<AuthorizedWorkspace[]> {
  const workspaces: AuthorizedWorkspace[] = [];

  let platformRepo: ReturnType<typeof createPlatformAdminRepositoryFromEnv>;
  try {
    platformRepo = createPlatformAdminRepositoryFromEnv(process.env);
    if (await platformRepo.isUserSuspended(userId)) {
      return [];
    }
  } catch {
    return [];
  }

  try {
    if (await platformRepo.isActivePlatformAdmin(userId)) {
      workspaces.push({
        kind: "platform",
        href: workspaceHomePath("platform"),
        label: "Administration plateforme"
      });
    }
  } catch {
    // Platform admin assignment lookup failed.
  }

  const brandResolution = await getRequestBrandResolution();
  const requestBrandId = requestBrandIdForAuthorization(brandResolution);

  try {
    const brandRepo = createBrandResellerRepositoryFromEnv(process.env);
    const resellerAdmin = await brandRepo.isActiveResellerAdmin(userId, requestBrandId);
    if (
      resellerAdmin
      && brandResolution.success
      && brandResolution.brand.id === resellerAdmin.brandId
    ) {
      workspaces.push({
        kind: "reseller",
        href: workspaceHomePath("reseller"),
        label: "Administration partenaire"
      });
    }
  } catch {
    // Reseller tables unavailable.
  }

  try {
    const authRepo = createAuthRepositoryFromEnv(process.env);
    const memberships = await authRepo.listMembershipsByUserId(userId);
    const orgRepoResult = createOrganizationPropertyUnitRepositoryFromEnv(process.env);
    if (orgRepoResult.success && memberships.length > 0) {
      const organizationsById = new Map<string, Organization | null>();
      const subscriptionsByOrgId = new Map<string, OrganizationSubscription | null>();
      await Promise.all(
        memberships.map(async (membership) => {
          try {
            organizationsById.set(
              membership.organizationId,
              await orgRepoResult.data.getOrganizationById(membership.organizationId)
            );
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
                subscriptionsByOrgId.set(orgId, await brandRepo.getOrganizationSubscription(orgId));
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

      const cookieStore = await cookies();
      const selection = selectBrandScopedMembership({
        memberships,
        organizationsById,
        requestBrandId,
        selectedOrganizationId: readSelectedOrganizationId(cookieStore),
        subscriptionsByOrgId
      });
      if (selection.usable.length > 0) {
        workspaces.push({
          kind: "operator",
          href: workspaceHomePath("operator"),
          label: "Gestion immobilière"
        });
      }
    }
  } catch {
    // Membership lookup failed.
  }

  try {
    const ownerRepo = createOwnerPortalAccessRepositoryFromEnv(process.env);
    const accesses = await ownerRepo.listOwnerPortalAccessesByUserId(userId);
    const orgRepoResult = createOrganizationPropertyUnitRepositoryFromEnv(process.env);
    if (orgRepoResult.success) {
      for (const access of accesses) {
        if (access.status !== "active") {
          continue;
        }
        const organization = await orgRepoResult.data.getOrganizationById(access.organizationId);
        if (!organization || organization.status === "suspended") {
          continue;
        }
        const brandId = organization.brandId && organization.brandId.length > 0
          ? organization.brandId
          : "brand_haraka";
        if (brandId !== requestBrandId) {
          continue;
        }
        workspaces.push({
          kind: "owner",
          href: workspaceHomePath("owner"),
          label: "Portail propriétaire"
        });
        break;
      }
    }
  } catch {
    // Owner portal lookup failed.
  }

  return workspaces;
}

export function resolvePostLoginPath(
  workspaces: AuthorizedWorkspace[],
  nextPath?: string | null
): string {
  if (
    nextPath
    && nextPath.startsWith("/")
    && !nextPath.startsWith("//")
  ) {
    return nextPath;
  }
  if (workspaces.length === 1) {
    return workspaces[0]?.href ?? "/account-type";
  }
  if (workspaces.length >= 2) {
    return "/select-workspace";
  }
  return "/account-type";
}
