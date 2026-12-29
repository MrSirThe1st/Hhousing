import { getRequestBrandResolution } from "../../../../../lib/brand/resolve-request-brand";
import { requestBrandIdForAuthorization } from "../../../../../lib/brand/request-brand-filter";
import { acceptTeamMemberInvitation } from "../../../../../api";
import { cookies } from "next/headers";
import { writeSelectedOrganizationId } from "../../../../../lib/brand/organization-cookie";
import { writeWorkspaceMode } from "../../../../../lib/auth/workspace-mode";
import { verifiedCookieUserId } from "../../../../../auth/session-adapter";
import {
  captureServerEvent,
  readPostHogDistinctId
} from "../../../../../lib/posthog-server";
import { createAuthRepo, createId, jsonResponse, parseJsonBody } from "../../../shared";

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await parseJsonBody(request);
  } catch {
    return jsonResponse(400, {
      success: false,
      code: "VALIDATION_ERROR",
      error: "Body must be valid JSON"
    });
  }

  const supabaseAdminUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseAdminUrl || !supabaseServiceRoleKey) {
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Supabase admin configuration missing"
    });
  }

  const userId = await verifiedCookieUserId();
  const result = await acceptTeamMemberInvitation(
    {
      body,
      session: userId ? { userId } : null
    },
    {
      requestBrandId: requestBrandIdForAuthorization(await getRequestBrandResolution()),
      repository: createAuthRepo(),
      createMembershipId: () => createId("mbr"),
      supabaseAdminUrl,
      supabaseServiceRoleKey
    }
  ).catch(() => null);
  if (!result) {
    return jsonResponse(500, {
      success: false, code: "INTERNAL_ERROR",
      error: "Activation interrompue. Rouvrez le lien et connectez-vous si votre compte a été créé."
    });
  }

  if (result.body.success) {
    const store = await cookies();
    writeSelectedOrganizationId(store, result.body.data.organizationId);
    writeWorkspaceMode(store, "operator");
  }
  if (result.body.success && userId) {
    await captureServerEvent({
      distinctId: readPostHogDistinctId(request, userId),
      event: "team_invitation_accepted",
      properties: {
        organization_id: result.body.data.organizationId,
        source: "api"
      }
    });
  }

  return jsonResponse(result.status, result.body);
}