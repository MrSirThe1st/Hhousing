import { patchResellerPackageEntitlements } from "../../../../../../api/reseller/reseller-admin";
import { extractAuthSessionFromCookies } from "../../../../../../auth/session-adapter";
import { jsonResponse, parseJsonBody } from "../../../../shared";
import { createResellerRouteDeps } from "../../../shared";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  const { id: packageId } = await context.params;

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
    const result = await patchResellerPackageEntitlements(
      session,
      packageId,
      body,
      deps
    );
    return jsonResponse(result.status, result.body);
  } catch (error) {
    console.error("PATCH /api/reseller/packages/[id]/entitlements failed", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to update package entitlements"
    });
  }
}
