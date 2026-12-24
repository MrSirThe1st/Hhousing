import { z } from "zod";
import { defaultInviteUrl } from "@/lib/notifications/tenant-links";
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
  const input = z.object({ confirmedPhone: z.string().max(64).optional(), retry: z.object({
    channel: z.enum(["email", "whatsapp"]), invitationId: z.string().min(1), attempt: z.string().uuid()
  }).optional() }).strict().safeParse(request.body ? await request.json().catch(() => null) : {});
  if (!input.success) return jsonResponse(400, {
    success: false, code: "VALIDATION_ERROR", error: "Demande d’invitation invalide."
  });
  const inviteLinkBaseUrl = defaultInviteUrl();
  const organizationRepositoryResult = createRepositoryFromEnv();
  const notificationDeps = createTenantInvitationNotificationDepsFromEnv();

  const result = await createTenantInvitation(
    {
      tenantId: id,
      retry: input.data.retry,
      confirmedPhone: input.data.confirmedPhone,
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

  if (result.body.success && result.body.data.notifications.some(n => n.status === "sent") && session !== null) {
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