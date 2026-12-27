import {
  inviteResellerStaff,
  listResellerStaff
} from "../../../../api/reseller/reseller-console";
import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import { createResellerAdminInvitationEmailSenderFromEnv } from "../../../../lib/email/resend";
import { resolveResellerStaffInviteBaseUrl } from "../../../../lib/reseller/invite-url";
import { jsonResponse, parseJsonBody } from "../../shared";
import { createResellerRouteDeps } from "../shared";

export async function GET(): Promise<Response> {
  try {
    const session = await extractAuthSessionFromCookies();
    const deps = await createResellerRouteDeps();
    const result = await listResellerStaff(session, deps);
    return jsonResponse(result.status, result.body);
  } catch (error) {
    console.error("GET /api/reseller/admins failed", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to list administrators"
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
    if (!session || session.role !== "reseller_admin") {
      return jsonResponse(session ? 403 : 401, {
        success: false,
        code: session ? "FORBIDDEN" : "UNAUTHORIZED",
        error: session ? "Reseller admin access required" : "Authentication required"
      });
    }
    let inviteLinkBaseUrl: string;
    try {
      inviteLinkBaseUrl = await resolveResellerStaffInviteBaseUrl({
        brandId: session.brandId,
        resellerId: session.resellerId,
        repository: deps.brandResellerRepository
      });
    } catch {
      return jsonResponse(409, {
        success: false,
        code: "CONFLICT",
        error: "No trusted brand host is configured for this reseller"
      });
    }
    const result = await inviteResellerStaff(session, body, {
      ...deps,
      inviteLinkBaseUrl,
      sendInvitationEmail: createResellerAdminInvitationEmailSenderFromEnv()
    });
    return jsonResponse(result.status, result.body);
  } catch (error) {
    console.error("POST /api/reseller/admins failed", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to invite administrator"
    });
  }
}
