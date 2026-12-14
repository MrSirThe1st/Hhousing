import {
  createBrandResellerRepositoryFromEnv,
  createPlatformAdminRepositoryFromEnv
} from "@hhousing/data-access";
import { grantResellerAdminHandler } from "../../../../api/admin/provisioning";
import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import { jsonResponse, parseJsonBody } from "../../shared";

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
    const platformRepo = createPlatformAdminRepositoryFromEnv(process.env);
    const result = await grantResellerAdminHandler(session, body, {
      brandResellerRepository: createBrandResellerRepositoryFromEnv(process.env),
      createPlatformAuditLog: (input) => platformRepo.createPlatformAuditLog(input)
    });
    return jsonResponse(result.status, result.body);
  } catch (error) {
    console.error("POST /api/admin/reseller-admins failed", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to grant reseller admin"
    });
  }
}
