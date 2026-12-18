import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../api/shared";
import { rejectIfApiPathModuleNotEntitled } from "../../../api/entitlements/require-module-entitlement";
import {
  createOperatorMaintenanceRequest,
  listOperatorMaintenanceRequests
} from "../../../api/maintenance/maintenance-request";
import { extractAuthSessionFromCookies } from "../../../auth/session-adapter";
import { filterMaintenanceRequestsByScope, getScopedPortfolioData } from "../../../lib/operator-scope-portfolio";
import { rejectIfV1FeatureDeferred } from "../../../lib/v1-deferred-feature-guard";
import {
  createId,
  createMaintenanceRepo,
  createTeamFunctionsRepo,
  jsonResponse,
  parseJsonBody
} from "../shared";

export async function GET(request: Request): Promise<Response> {
  const access = requireOperatorSession(await extractAuthSessionFromCookies());
  if (!access.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(access.code), access);
  }
  const entitlementDenied = await rejectIfApiPathModuleNotEntitled(
    access.data.organizationId,
    new URL(request.url).pathname
  );
  if (entitlementDenied) {
    return jsonResponse(mapErrorCodeToHttpStatus(entitlementDenied.code), entitlementDenied);
  }

  const deferred = rejectIfV1FeatureDeferred("maintenance");
  if (deferred !== null) {
    return jsonResponse(403, deferred);
  }

  const deps = {
    repository: createMaintenanceRepo(),
    teamFunctionsRepository: createTeamFunctionsRepo()
  };
  const result = await listOperatorMaintenanceRequests(access.data, deps);
  if (!result.body.success) {
    return jsonResponse(result.status, result.body);
  }

  const scoped = await getScopedPortfolioData(access.data);
  const { resolveAccessibleMaintenancePhotoUrls } = await import("../../../lib/storage/maintenance-photos");
  const requests = await Promise.all(
    filterMaintenanceRequestsByScope(result.body.data.requests, scoped).map(async (request) => ({
      ...request,
      photoUrls: await resolveAccessibleMaintenancePhotoUrls(request.photoUrls, request.organizationId)
    }))
  );
  return jsonResponse(200, {
    success: true,
    data: {
      requests
    }
  });
}

export async function POST(request: Request): Promise<Response> {
  const access = requireOperatorSession(await extractAuthSessionFromCookies());
  if (!access.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(access.code), access);
  }
  const entitlementDenied = await rejectIfApiPathModuleNotEntitled(
    access.data.organizationId,
    new URL(request.url).pathname
  );
  if (entitlementDenied) {
    return jsonResponse(mapErrorCodeToHttpStatus(entitlementDenied.code), entitlementDenied);
  }

  const deferred = rejectIfV1FeatureDeferred("maintenance");
  if (deferred !== null) {
    return jsonResponse(403, deferred);
  }

  let body: unknown;
  try {
    body = await parseJsonBody(request);
  } catch {
    return jsonResponse(400, {
      success: false,
      code: "VALIDATION_ERROR",
      error: "Le corps de la requête est invalide."
    });
  }

  const scoped = await getScopedPortfolioData(access.data);
  const result = await createOperatorMaintenanceRequest(
    {
      session: access.data,
      body,
      unitAllowed: (unitId) => scoped.unitIds.has(unitId),
      tenantAllowed: (unitId, tenantId) =>
        scoped.leases.some((lease) => lease.unitId === unitId && lease.tenantId === tenantId)
    },
    {
      repository: createMaintenanceRepo(),
      teamFunctionsRepository: createTeamFunctionsRepo(),
      createId: () => createId("mnt")
    }
  );

  if (!result.body.success) {
    return jsonResponse(result.status, result.body);
  }

  const { resolveAccessibleMaintenancePhotoUrls } = await import("../../../lib/storage/maintenance-photos");
  return jsonResponse(result.status, {
    success: true,
    data: {
      ...result.body.data,
      photoUrls: await resolveAccessibleMaintenancePhotoUrls(result.body.data.photoUrls, result.body.data.organizationId)
    }
  });
}
