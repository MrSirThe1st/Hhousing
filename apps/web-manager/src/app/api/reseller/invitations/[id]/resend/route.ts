import { resendInvitationHandler } from "../../../../../../api/reseller/reseller-invitations";
import { extractAuthSessionFromCookies } from "../../../../../../auth/session-adapter";
import { createResellerCustomerInvitationEmailSenderFromEnv } from "../../../../../../lib/email/resend";
import { jsonResponse } from "../../../../shared";
import { createResellerRouteDeps } from "../../../shared";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  const { id } = await context.params;
  try {
    const session = await extractAuthSessionFromCookies();
    const deps = await createResellerRouteDeps();
    const result = await resendInvitationHandler(session, id, {
      ...deps,
      inviteLinkBaseUrl:
        process.env.RESELLER_CUSTOMER_INVITE_URL_BASE?.trim()
        || `${(process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000").replace(/\/$/, "")}/activate`,
      sendInvitationEmail: createResellerCustomerInvitationEmailSenderFromEnv()
    });
    return jsonResponse(result.status, result.body);
  } catch (error) {
    console.error("POST /api/reseller/invitations/[id]/resend failed", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to resend invitation"
    });
  }
}
