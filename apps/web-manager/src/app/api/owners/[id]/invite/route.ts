import { inviteOwner } from "../../../../../api";
import { rejectIfApiPathModuleNotEntitled } from "../../../../../api/entitlements/require-module-entitlement";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../../../api/shared";
import { extractAuthSessionFromCookies } from "../../../../../auth/session-adapter";
import { rejectIfIndividualExperience } from "../../../../../lib/entreprise-experience-guard";
import { createOwnerInvitationEmailSenderFromEnv } from "../../../../../lib/email/resend";
import {
  createId,
  createRepositoryFromEnv,
  createTeamFunctionsRepo,
  jsonResponse,
  parseJsonBody
} from "../../../shared";
import { createOwnerPortalAccessRepositoryFromEnv } from "@hhousing/data-access";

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
  const experienceDenied = await rejectIfIndividualExperience(session);
  if (experienceDenied !== null) {
    return experienceDenied;
  }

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

  const { id } = await params;
  const propertyRepositoryResult = createRepositoryFromEnv();
  if (!propertyRepositoryResult.success) {
    return jsonResponse(500, propertyRepositoryResult);
  }

  const result = await inviteOwner(
    {
      ownerId: id,
      body,
      session
    },
    {
      repository: createOwnerPortalAccessRepositoryFromEnv(process.env),
      propertyRepository: propertyRepositoryResult.data,
      createId: () => createId("owi"),
      inviteLinkBaseUrl:
        process.env.OWNER_PORTAL_INVITE_URL_BASE?.trim() ||
        "http://localhost:3001/owner-invite",
      sendInvitationEmail: createOwnerInvitationEmailSenderFromEnv(),
      teamFunctionsRepository: createTeamFunctionsRepo()
    }
  );

  return jsonResponse(result.status, result.body);
}
