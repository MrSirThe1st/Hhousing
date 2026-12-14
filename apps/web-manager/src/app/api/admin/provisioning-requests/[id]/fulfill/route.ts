import {
  createBrandResellerRepositoryFromEnv,
  createPlatformAdminRepositoryFromEnv
} from "@hhousing/data-access";
import { fulfillProvisioningRequestHandler } from "../../../../../../api/admin/provisioning";
import { extractAuthSessionFromCookies } from "../../../../../../auth/session-adapter";
import { jsonResponse, parseJsonBody } from "../../../../shared";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  const { id: requestId } = await context.params;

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
    const platformRepo = createPlatformAdminRepositoryFromEnv(process.env);
    const result = await fulfillProvisioningRequestHandler(session, requestId, body, {
      brandResellerRepository: createBrandResellerRepositoryFromEnv(process.env),
      createPlatformAuditLog: (input) => platformRepo.createPlatformAuditLog(input)
    });
    return jsonResponse(result.status, result.body);
  } catch (error) {
    console.error("POST /api/admin/provisioning-requests/[id]/fulfill failed", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to fulfill provisioning request"
    });
  }
}
