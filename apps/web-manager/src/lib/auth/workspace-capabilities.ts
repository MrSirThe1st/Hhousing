import {
  createAuthRepositoryFromEnv,
  createBrandResellerRepositoryFromEnv,
  createOrganizationPropertyUnitRepositoryFromEnv
} from "@hhousing/data-access";
import type { Organization, OrganizationMembership, OrganizationSubscription } from "@hhousing/domain";
import { cookies } from "next/headers";
import { getRequestBrandResolution } from "../brand/resolve-request-brand";
import { selectBrandScopedMembership } from "../brand/select-brand-membership";
import { readSelectedOrganizationId } from "../brand/organization-cookie";
import { readWorkspaceMode, type WorkspaceMode } from "./workspace-mode";

export type WorkspaceCapabilities = {
  canReseller: boolean;
  canOperator: boolean;
  mode: WorkspaceMode;
};

async function loadBrandOperatorMemberships(
  userId: string,
  requestBrandId: string | null
): Promise<OrganizationMembership[]> {
  const authRepo = createAuthRepositoryFromEnv(process.env);
  const memberships = await authRepo.listMembershipsByUserId(userId);
  if (memberships.length === 0) {
    return [];
  }

  const orgRepoResult = createOrganizationPropertyUnitRepositoryFromEnv(process.env);
  if (!orgRepoResult.success) {
    return [];
  }

  const organizationsById = new Map<string, Organization | null>();
  const subscriptionsByOrgId = new Map<string, OrganizationSubscription | null>();

  await Promise.all(
    memberships.map(async (membership) => {
      try {
        const organization = await orgRepoResult.data.getOrganizationById(membership.organizationId);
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

  const cookieStore = await cookies();
  const selection = selectBrandScopedMembership({
    memberships,
    organizationsById,
    requestBrandId,
    selectedOrganizationId: readSelectedOrganizationId(cookieStore),
    subscriptionsByOrgId
  });

  return selection.usable;
}

export async function getWorkspaceCapabilitiesForUser(
  userId: string
): Promise<WorkspaceCapabilities> {
  const brandResolution = await getRequestBrandResolution();
  const requestBrandId =
    brandResolution.success
      ? brandResolution.brand.id
      : brandResolution.code === "repository_unavailable"
        ? null
        : "__host_not_allowlisted__";

  let canReseller = false;
  try {
    const brandRepo = createBrandResellerRepositoryFromEnv(process.env);
    const resellerAdmin = await brandRepo.isActiveResellerAdmin(userId);
    if (resellerAdmin) {
      const brandOk =
        (!brandResolution.success && brandResolution.code === "repository_unavailable")
        || (brandResolution.success && brandResolution.brand.id === resellerAdmin.brandId);
      canReseller = brandOk;
    }
  } catch {
    canReseller = false;
  }

  const usableMemberships = await loadBrandOperatorMemberships(userId, requestBrandId);
  const canOperator = usableMemberships.length > 0;

  const cookieStore = await cookies();
  let mode = readWorkspaceMode(cookieStore);
  if (mode === "operator" && !canOperator) {
    mode = "reseller";
  }
  if (mode === "reseller" && !canReseller && canOperator) {
    mode = "operator";
  }

  return { canReseller, canOperator, mode };
}