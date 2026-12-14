import {
  deleteOrgServiceProvider,
  updateOrgServiceProvider
} from "../../../../api/prestataires/prestataires";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../../api/shared";
import { rejectIfApiPathModuleNotEntitled } from "../../../../api/entitlements/require-module-entitlement";
import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import {
  createId,
  createServiceProviderRepo,
  createTeamFunctionsRepo,
  jsonResponse,
  parseJsonBody
} from "../../shared";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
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

  const { id } = await context.params;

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

  const result = await updateOrgServiceProvider(
    { id, body, session: access.data },
    {
      repository: createServiceProviderRepo(),
      teamFunctionsRepository: createTeamFunctionsRepo(),
      createId: () => createId("sp")
    }
  );

  return jsonResponse(result.status, result.body);
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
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

  const { id } = await context.params;

  const result = await deleteOrgServiceProvider(
    { id, session: access.data },
    {
      repository: createServiceProviderRepo(),
      teamFunctionsRepository: createTeamFunctionsRepo(),
      createId: () => createId("sp")
    }
  );

  return jsonResponse(result.status, result.body);
}
