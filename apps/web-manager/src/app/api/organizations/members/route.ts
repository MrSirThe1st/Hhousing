import { teamInviteUrl } from "../../../../lib/brand/team-invite-url";
import {
  inviteOperator,
  listOrganizationMembers
} from "../../../../api";
import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import { rejectIfIndividualExperience } from "../../../../lib/entreprise-experience-guard";
import { createAuthRepo, createId, createTeamFunctionsRepo, jsonResponse, parseJsonBody } from "../../shared";
import { createTeamMemberInvitationEmailSenderFromEnv } from "../../../../lib/email/resend";

export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url);

  const result = await listOrganizationMembers(
    {
      session: await extractAuthSessionFromCookies(),
      organizationId: searchParams.get("organizationId")
    },
    { repository: createAuthRepo() }
  );

  return jsonResponse(result.status, result.body);
}

export async function POST(request: Request): Promise<Response> {
  const session = await extractAuthSessionFromCookies();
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

  const inviteLinkBaseUrl = await teamInviteUrl(session);
  if (!inviteLinkBaseUrl) {
    return jsonResponse(403, { success: false, code: "FORBIDDEN", error: "Organisation non autorisée sur ce domaine." });
  }
  const result = await inviteOperator(
    {
      body,
      session
    },
    {
      repository: createAuthRepo(),
      teamFunctionsRepository: createTeamFunctionsRepo(),
      createId: () => createId("tmi"),
      inviteLinkBaseUrl,
      sendInvitationEmail: createTeamMemberInvitationEmailSenderFromEnv()
    }
  );

  return jsonResponse(result.status, result.body);
}
