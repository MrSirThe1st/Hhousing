import { Permission } from "@hhousing/api-contracts";
import type { MoveOutListItem } from "@hhousing/data-access";
import { lazyApplyDueMoveOutsForOrganization } from "../../../api/leases/move-out";
import { requirePermission } from "../../../api/organizations/permissions";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../api/shared";
import { rejectIfApiPathModuleNotEntitled } from "../../../api/entitlements/require-module-entitlement";
import { extractAuthSessionFromCookies } from "../../../auth/session-adapter";
import {
  createFinanceLedgerRepo,
  createId,
  createTeamFunctionsRepo,
  createTenantLeaseRepo,
  jsonResponse
} from "../shared";

export type GetMoveOutsOutput = MoveOutListItem[];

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
  await lazyApplyDueMoveOutsForOrganization(access.data.organizationId, repository, {
    ledger: createFinanceLedgerRepo(),
    createLedgerPublicId: () => createId("fle"),
    createdByUserId: access.data.userId
  });
  const data: GetMoveOutsOutput = await repository.listMoveOutsByOrganization(access.data.organizationId);

  return jsonResponse(200, { success: true, data });
}
