import { createTenantInvitation } from "../../../../../api";
import { rejectIfApiPathModuleNotEntitled } from "../../../../../api/entitlements/require-module-entitlement";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../../../api/shared";
import { extractAuthSessionFromCookies } from "../../../../../auth/session-adapter";
import { createTenantInvitationNotificationDepsFromEnv } from "../../../../../lib/notifications/tenant-invitation-notifiers";
import {
  captureServerEvent,
  readPostHogDistinctId
} from "../../../../../lib/posthog-server";
import { createId, createRepositoryFromEnv, createTeamFunctionsRepo, createTenantLeaseRepo, jsonResponse } from "../../../shared";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  const access = requireOperatorSession(await extractAuthSessionFromCookies());
  if (!access.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(access.code), access);
  }
  const entitlementDenied = await rejectIfApiPathModuleNotEntitled(
    access.data.organizationId,
    new URL(request.url).pathname
  );
  if (entitlementDenied) {
    return jsonResponse(mapErrorCodeToHttpStatus(entitlementDenied.code), entitlementDenied);
  }
  const session = access.data;

  const { id } = await params;
  const inviteLinkBaseUrl =
    process.env.MOBILE_TENANT_INVITE_URL_BASE?.trim()
    || `${(process.env.NEXT_PUBLIC_APP_URL ?? "https://www.harakaproperty.com").replace(/\/$/, "")}/invite`;
  const organizationRepositoryResult = createRepositoryFromEnv();
  const notificationDeps = createTenantInvitationNotificationDepsFromEnv();

  const result = await createTenantInvitation(
    {
      tenantId: id,
      session
    },
    {
      repository: createTenantLeaseRepo(),
      teamFunctionsRepository: createTeamFunctionsRepo(),
      organizationRepository: organizationRepositoryResult.success ? organizationRepositoryResult.data : undefined,
      createId: () => createId("tin"),
      inviteLinkBaseUrl,
      ...notificationDeps
    }
  );

  if (result.body.success && session !== null) {
    await captureServerEvent({
      distinctId: readPostHogDistinctId(request, session.userId),
      event: "tenant_invited",
      properties: {
        organization_id: "organizationId" in session ? session.organizationId : undefined,
        source: "api"
      }
    });
  }

  return jsonResponse(result.status, result.body);
}