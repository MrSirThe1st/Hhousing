import {
  createInvitationHandler,
  listInvitationsHandler
} from "../../../../api/reseller/reseller-invitations";
import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import { createResellerCustomerInvitationEmailSenderFromEnv } from "../../../../lib/email/resend";
import { jsonResponse, parseJsonBody } from "../../shared";
import { createResellerRouteDeps } from "../shared";

export async function GET(): Promise<Response> {
  try {
    const session = await extractAuthSessionFromCookies();
    const deps = await createResellerRouteDeps();
    const result = await listInvitationsHandler(session, deps);
    return jsonResponse(result.status, result.body);
  } catch (error) {
    console.error("GET /api/reseller/invitations failed", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to list invitations"
    });
  }
}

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

  try {
    const session = await extractAuthSessionFromCookies();
    const deps = await createResellerRouteDeps();
    const result = await createInvitationHandler(session, body, {
      ...deps,
      inviteLinkBaseUrl:
        process.env.RESELLER_CUSTOMER_INVITE_URL_BASE?.trim()
        || `${(process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000").replace(/\/$/, "")}/activate`,
      sendInvitationEmail: createResellerCustomerInvitationEmailSenderFromEnv()
    });
    return jsonResponse(result.status, result.body);
  } catch (error) {
    console.error("POST /api/reseller/invitations failed", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to create invitation"
    });
  }
}