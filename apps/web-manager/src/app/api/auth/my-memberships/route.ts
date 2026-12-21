import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import { createAuthRepositoryFromEnv, createOrganizationPropertyUnitRepositoryFromEnv } from "@hhousing/data-access";
import { getRequestBrandResolution } from "../../../../lib/brand/resolve-request-brand";
import { requestBrandIdForAuthorization } from "../../../../lib/brand/request-brand-filter";
import { selectBrandScopedMembership } from "../../../../lib/brand/select-brand-membership";
import type { Organization, OrganizationSubscription } from "@hhousing/domain";
import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";

export async function GET(): Promise<Response> {
  const session = await extractAuthSessionFromCookies();
  if (!session) {
    return new Response(JSON.stringify({ memberships: [] }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  }

  const brandResolution = await getRequestBrandResolution();
  const requestBrandId = requestBrandIdForAuthorization(brandResolution);
  const authRepo = createAuthRepositoryFromEnv(process.env);
  const memberships = await authRepo.listMembershipsByUserId(session.userId);
  const orgRepoResult = createOrganizationPropertyUnitRepositoryFromEnv(process.env);
  const organizationsById = new Map<string, Organization | null>();
  const subscriptionsByOrgId = new Map<string, OrganizationSubscription | null>();

  if (orgRepoResult.success) {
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
  }

  const selection = selectBrandScopedMembership({
    memberships,
    organizationsById,
    requestBrandId,
    selectedOrganizationId: null,
    subscriptionsByOrgId
  });

  return new Response(JSON.stringify({ memberships: selection.usable }), {
    status: 200,
    headers: { "Content-Type": "application/json" }
  });
}
