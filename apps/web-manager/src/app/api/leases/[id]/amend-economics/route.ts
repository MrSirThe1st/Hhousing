import { amendLeaseEconomics } from "../../../../../api/leases/amend-lease-economics";
import { rejectIfApiPathModuleNotEntitled } from "../../../../../api/entitlements/require-module-entitlement";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../../../api/shared";
import { extractAuthSessionFromCookies } from "../../../../../auth/session-adapter";
import {
  createId,
  createTeamFunctionsRepo,
  createTenantLeaseRepo,
  jsonResponse,
  parseJsonBody
} from "../../../shared";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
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

  const { id } = await params;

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

  // Ensure body leaseId matches path when omitted.
  if (typeof body === "object" && body !== null) {
    const payload = body as Record<string, unknown>;
    if (payload.leaseId === undefined) {
      body = { ...payload, leaseId: id };
    }
  }

  const result = await amendLeaseEconomics(
    {
      leaseId: id,
      body,
      session: access.data
    },
    {
      repository: createTenantLeaseRepo(),
      teamFunctionsRepository: createTeamFunctionsRepo(),
      createId: () => createId("let")
    }
  );

  return jsonResponse(result.status, result.body);
}
