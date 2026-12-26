import {
  patchResellerStaffPermissions,
  revokeResellerStaff
} from "../../../../../api/reseller/reseller-console";
import { extractAuthSessionFromCookies } from "../../../../../auth/session-adapter";
import { jsonResponse, parseJsonBody } from "../../../shared";
import { createResellerRouteDeps } from "../../shared";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ userId: string }> }
): Promise<Response> {
  const { userId } = await context.params;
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
    const result = await patchResellerStaffPermissions(session, userId, body, deps);
    return jsonResponse(result.status, result.body);
  } catch (error) {
    console.error("PATCH /api/reseller/admins/[userId] failed", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to update administrator"
    });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ userId: string }> }
): Promise<Response> {
  const { userId } = await context.params;
  try {
    const session = await extractAuthSessionFromCookies();
    const deps = await createResellerRouteDeps();
    const result = await revokeResellerStaff(session, userId, deps);
    return jsonResponse(result.status, result.body);
  } catch (error) {
    console.error("DELETE /api/reseller/admins/[userId] failed", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to revoke administrator"
    });
  }
}
