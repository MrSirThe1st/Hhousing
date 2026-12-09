import { extractTenantSessionFromRequest } from "../../../../auth/session-adapter";
import { mapErrorCodeToHttpStatus } from "../../../../api/shared";
import {
  createTenantMaintenanceRequest,
  listTenantMaintenanceRequests
} from "../../../../api/maintenance/maintenance-request";
import { rejectIfV1FeatureDeferred } from "../../../../lib/v1-deferred-feature-guard";
import {
  createId,
  createMaintenanceRepo,
  createTenantLeaseRepo,
  jsonResponse,
  parseJsonBody
} from "../../shared";

export async function GET(request: Request): Promise<Response> {
  const access = await extractTenantSessionFromRequest(request);
  if (!access.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(access.code), access, request);
  }

  const deferred = rejectIfV1FeatureDeferred("maintenance");
  if (deferred !== null) {
    return jsonResponse(403, deferred, request);
  }

  try {
    const result = await listTenantMaintenanceRequests(access.data, {
      repository: createMaintenanceRepo()
    });
    return jsonResponse(result.status, result.body, request);
  } catch (error) {
    console.error("Failed to list tenant maintenance requests", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Impossible de charger les demandes."
    }, request);
  }
}

export async function POST(request: Request): Promise<Response> {
  const access = await extractTenantSessionFromRequest(request);
  if (!access.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(access.code), access, request);
  }

  const deferred = rejectIfV1FeatureDeferred("maintenance");
  if (deferred !== null) {
    return jsonResponse(403, deferred, request);
  }

  let body: unknown;
  try {
    body = await parseJsonBody(request);
  } catch {
    return jsonResponse(400, {
      success: false,
      code: "VALIDATION_ERROR",
      error: "Le corps de la requête est invalide."
    }, request);
  }

  try {
    const result = await createTenantMaintenanceRequest(access.data, body, {
      repository: createMaintenanceRepo(),
      leaseRepository: createTenantLeaseRepo(),
      createId: () => createId("mnt")
    });
    return jsonResponse(result.status, result.body, request);
  } catch (error) {
    console.error("Failed to create tenant maintenance request", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Impossible d'enregistrer la demande."
    }, request);
  }
}
