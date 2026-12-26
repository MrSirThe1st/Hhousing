import { revokeResellerStaffInvitation } from "../../../../../../../api/reseller/reseller-console";
import { extractAuthSessionFromCookies } from "../../../../../../../auth/session-adapter";
import { jsonResponse } from "../../../../../shared";
import { createResellerRouteDeps } from "../../../../shared";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  const { id } = await context.params;
  try {
    const session = await extractAuthSessionFromCookies();
    const deps = await createResellerRouteDeps();
    const result = await revokeResellerStaffInvitation(session, id, deps);
    return jsonResponse(result.status, result.body);
  } catch (error) {
    console.error("POST /api/reseller/admins/invitations/[id]/revoke failed", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to revoke invitation"
    });
  }
}
