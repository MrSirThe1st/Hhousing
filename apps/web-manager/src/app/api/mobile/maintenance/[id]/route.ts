import { extractTenantSessionFromRequest } from "../../../../../auth/session-adapter";
import { mapErrorCodeToHttpStatus } from "../../../../../api/shared";
import { getTenantMaintenanceRequest } from "../../../../../api/maintenance/maintenance-request";
import { rejectIfV1FeatureDeferred } from "../../../../../lib/v1-deferred-feature-guard";
import { createMaintenanceRepo, createTenantLeaseRepo, jsonResponse } from "../../../shared";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  const access = await extractTenantSessionFromRequest(request);
  if (!access.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(access.code), access, request);
  }

  const deferred = rejectIfV1FeatureDeferred("maintenance");
  if (deferred !== null) {
    return jsonResponse(403, deferred, request);
  }

  const { id } = await context.params;

  try {
    const result = await getTenantMaintenanceRequest(access.data, id, {
      repository: createMaintenanceRepo(),
      leaseRepository: createTenantLeaseRepo()
    });
    if (result.body.success) {
      const { resolveAccessibleMaintenancePhotoUrls } = await import(
        "../../../../../lib/storage/maintenance-photos"
      );
      return jsonResponse(
        200,
        {
          success: true,
          data: {
            ...result.body.data,
            request: {
              ...result.body.data.request,
              photoUrls: await resolveAccessibleMaintenancePhotoUrls(result.body.data.request.photoUrls, access.data.organizationId)
            }
          }
        },
        request
      );
    }
    return jsonResponse(result.status, result.body, request);
  } catch (error) {
    console.error("Failed to fetch tenant maintenance request", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Impossible de charger la demande."
    }, request);
  }
}
