import {
  createBrandResellerRepositoryFromEnv,
  createPlatformAdminRepositoryFromEnv
} from "@hhousing/data-access";
import { listPendingProvisioningRequests } from "../../../../api/admin/provisioning";
import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import { jsonResponse } from "../../shared";

export async function GET(): Promise<Response> {
  try {
    const session = await extractAuthSessionFromCookies();
    const platformRepo = createPlatformAdminRepositoryFromEnv(process.env);
    const result = await listPendingProvisioningRequests(session, {
      brandResellerRepository: createBrandResellerRepositoryFromEnv(process.env),
      createPlatformAuditLog: (input) => platformRepo.createPlatformAuditLog(input)
    });
    return jsonResponse(result.status, result.body);
  } catch (error) {
    console.error("GET /api/admin/provisioning-requests failed", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to list provisioning requests"
    });
  }
}
