import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../../api/shared";
import { rejectIfApiPathModuleNotEntitled } from "../../../../api/entitlements/require-module-entitlement";
import {
  getOperatorMaintenanceRequest,
  updateOperatorMaintenanceRequest
} from "../../../../api/maintenance/maintenance-request";
import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import { getScopedPortfolioData } from "../../../../lib/operator-scope-portfolio";
import { rejectIfV1FeatureDeferred } from "../../../../lib/v1-deferred-feature-guard";
import {
  createId,
  createMaintenanceRepo,
  createTeamFunctionsRepo,
  jsonResponse,
  parseJsonBody
} from "../../shared";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext): Promise<Response> {
  const access = requireOperatorSession(await extractAuthSessionFromCookies());
  if (!access.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(access.code), access);
  }
  const entitlementDenied = await rejectIfApiPathModuleNotEntitled(
    access.data.organizationId,
    new URL(_request.url).pathname
  );
  if (entitlementDenied) {
    return jsonResponse(mapErrorCodeToHttpStatus(entitlementDenied.code), entitlementDenied);
  }

  const deferred = rejectIfV1FeatureDeferred("maintenance");
  if (deferred !== null) {
    return jsonResponse(403, deferred);
  }

  const { id } = await context.params;
  const scoped = await getScopedPortfolioData(access.data);
  const result = await getOperatorMaintenanceRequest(
    {
      session: access.data,
      requestId: id,
      unitAllowed: (unitId) => scoped.unitIds.has(unitId)
    },
    {
      repository: createMaintenanceRepo(),
      teamFunctionsRepository: createTeamFunctionsRepo()
    }
  );

  return jsonResponse(result.status, result.body);
}

export async function PATCH(request: Request, context: RouteContext): Promise<Response> {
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

  const { id } = await context.params;
  const scoped = await getScopedPortfolioData(access.data);
  const result = await updateOperatorMaintenanceRequest(
    {
      session: access.data,
      requestId: id,
      body,
      unitAllowed: (unitId) => scoped.unitIds.has(unitId)
    },
    {
      repository: createMaintenanceRepo(),
      teamFunctionsRepository: createTeamFunctionsRepo(),
      createId: () => createId("mnt")
    }
  );

  return jsonResponse(result.status, result.body);
}
