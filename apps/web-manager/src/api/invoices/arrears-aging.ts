import type { ApiResult, AuthSession, GetArrearsAgingOutput } from "@hhousing/api-contracts";
import { Permission } from "@hhousing/api-contracts";
import type { InvoiceRepository } from "@hhousing/data-access";
import { computeArrearsAging } from "@hhousing/domain";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../shared";
import type { TeamPermissionRepository } from "../organizations/permissions";
import { requirePermission } from "../organizations/permissions";

export interface GetArrearsAgingRequest {
  organizationId: string | null;
  asOfDate: string | null;
  session: AuthSession | null;
}

export interface GetArrearsAgingResponse {
  status: number;
  body: ApiResult<GetArrearsAgingOutput>;
}

export interface GetArrearsAgingDeps {
  repository: InvoiceRepository;
  teamFunctionsRepository: TeamPermissionRepository;
  todayIsoDate?: () => string;
}

/**
 * NHO-35: arrears aging buckets from issued/partial invoice remaining balances.
 */
export async function getArrearsAging(
  request: GetArrearsAgingRequest,
  deps: GetArrearsAgingDeps
): Promise<GetArrearsAgingResponse> {
  const sessionResult = requireOperatorSession(request.session);
  if (!sessionResult.success) {
    return { status: mapErrorCodeToHttpStatus(sessionResult.code), body: sessionResult };
  }

  const permissionResult = await requirePermission(
    sessionResult.data,
    Permission.VIEW_PAYMENTS,
    deps.teamFunctionsRepository
  );
  if (!permissionResult.success) {
    return { status: 403, body: permissionResult };
  }

  const organizationId = request.organizationId ?? sessionResult.data.organizationId ?? "";
  if (organizationId !== sessionResult.data.organizationId) {
    return {
      status: 403,
      body: { success: false, code: "FORBIDDEN", error: "Organization mismatch" }
    };
  }

  const asOfDate =
    request.asOfDate
    ?? (deps.todayIsoDate ? deps.todayIsoDate() : new Date().toISOString().slice(0, 10));

  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOfDate)) {
    return {
      status: 400,
      body: {
        success: false,
        code: "VALIDATION_ERROR",
        error: "asOfDate must be YYYY-MM-DD"
      }
    };
  }

  const openInvoices = await deps.repository.listOpenInvoiceArrears(organizationId);
  const aging = computeArrearsAging(openInvoices, asOfDate);

  return {
    status: 200,
    body: { success: true, data: aging }
  };
}
