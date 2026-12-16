import { randomUUID } from "crypto";
import {
  createMaintenanceRepositoryFromEnv,
  createPlatformAdminRepositoryFromEnv
} from "@hhousing/data-access";
import {
  getMaintenanceSnapshotHandler,
  patchMaintenanceHandler
} from "../../../../api/admin/maintenance";
import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import { jsonResponse, parseJsonBody } from "../../shared";

export async function GET(): Promise<Response> {
  try {
    const session = await extractAuthSessionFromCookies();
    const platformRepo = createPlatformAdminRepositoryFromEnv(process.env);
    const result = await getMaintenanceSnapshotHandler(session, {
      maintenanceRepository: createMaintenanceRepositoryFromEnv(process.env),
      createPlatformAuditLog: (input) => platformRepo.createPlatformAuditLog(input),
      createId: () => randomUUID()
    });
    return jsonResponse(result.status, result.body);
  } catch (error) {
    console.error("GET /api/admin/maintenance failed", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to load maintenance settings"
    });
  }
}

export async function PATCH(request: Request): Promise<Response> {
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
    const result = await patchMaintenanceHandler(session, body, {
      maintenanceRepository: createMaintenanceRepositoryFromEnv(process.env),
      createPlatformAuditLog: (input) => platformRepo.createPlatformAuditLog(input),
      createId: () => randomUUID()
    });
    return jsonResponse(result.status, result.body);
  } catch (error) {
    console.error("PATCH /api/admin/maintenance failed", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to update maintenance settings"
    });
  }
}
