import { Permission } from "@hhousing/api-contracts";
import { requirePermission } from "../../../../api/organizations/permissions";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../../api/shared";
import { rejectIfApiPathModuleNotEntitled } from "../../../../api/entitlements/require-module-entitlement";
import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import { createTeamFunctionsRepo, createTenantLeaseRepo, jsonResponse } from "../../shared";

export type GetLatestLedgerEventOutput = { ledgerEventId: number | null };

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

  const permissionResult = await requirePermission(
    access.data,
    Permission.VIEW_LEASE,
    createTeamFunctionsRepo()
  );
  if (!permissionResult.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(permissionResult.code), permissionResult);
  }

  const repository = createTenantLeaseRepo();
  const ledgerEventId = await repository.getLatestLedgerEventId(access.data.organizationId);
  const data: GetLatestLedgerEventOutput = { ledgerEventId };

  return jsonResponse(200, { success: true, data });
}
