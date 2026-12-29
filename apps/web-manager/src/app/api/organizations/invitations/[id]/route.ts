import { teamInviteUrl } from "../../../../../lib/brand/team-invite-url";
import {
  resendTeamMemberInvitation,
  revokeTeamMemberInvitation
} from "../../../../../api";
import { extractAuthSessionFromCookies } from "../../../../../auth/session-adapter";
import {
  createAuthRepo,
  createTeamFunctionsRepo,
  createId,
  jsonResponse
} from "../../../shared";
import { createTeamMemberInvitationEmailSenderFromEnv } from "../../../../../lib/email/resend";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  const { id } = await params;

  const session = await extractAuthSessionFromCookies();
  const inviteLinkBaseUrl = await teamInviteUrl(session);
  if (!inviteLinkBaseUrl) {
    return jsonResponse(403, { success: false, code: "FORBIDDEN", error: "Organisation non autorisée sur ce domaine." });
  }
  const result = await resendTeamMemberInvitation(
    {
      invitationId: id,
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

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  const { id } = await params;

  const result = await revokeTeamMemberInvitation(
    {
      invitationId: id,
      session: await extractAuthSessionFromCookies()
    },
    {
      repository: createAuthRepo(),
      teamFunctionsRepository: createTeamFunctionsRepo()
    }
  );

  return jsonResponse(result.status, result.body);
}