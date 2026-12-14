import type {
  AmendLeaseEconomicsOutput,
  ApiResult,
  AuthSession
} from "@hhousing/api-contracts";
import { Permission, parseAmendLeaseEconomicsInput } from "@hhousing/api-contracts";
import type { TenantLeaseRepository } from "@hhousing/data-access";
import { logOperatorAuditEvent } from "../audit-log";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../shared";
import type { TeamPermissionRepository } from "../organizations/permissions";
import { requirePermission } from "../organizations/permissions";

export interface AmendLeaseEconomicsRequest {
  leaseId: string;
  body: unknown;
  session: AuthSession | null;
}

export interface AmendLeaseEconomicsResponse {
  status: number;
  body: ApiResult<AmendLeaseEconomicsOutput>;
}

export interface AmendLeaseEconomicsDeps {
  repository: TenantLeaseRepository;
  teamFunctionsRepository: TeamPermissionRepository;
  createId: () => string;
}

/**
 * NHO-34: effective-dated rent amend.
 * Inserts lease_economic_terms; sets leases.monthly_rent_amount to latest term by
 * effective_date (forward billing). Does not rewrite past invoices/payments/ledger.
 */
export async function amendLeaseEconomics(
  request: AmendLeaseEconomicsRequest,
  deps: AmendLeaseEconomicsDeps
): Promise<AmendLeaseEconomicsResponse> {
  const sessionResult = requireOperatorSession(request.session);
  if (!sessionResult.success) {
    return { status: mapErrorCodeToHttpStatus(sessionResult.code), body: sessionResult };
  }

  const permissionResult = await requirePermission(
    sessionResult.data,
    Permission.EDIT_LEASE,
    deps.teamFunctionsRepository,
    true
  );
  if (!permissionResult.success) {
    return { status: 403, body: permissionResult };
  }

  const parsed = parseAmendLeaseEconomicsInput(
    request.body,
    sessionResult.data.organizationId,
    request.leaseId
  );
  if (!parsed.success) {
    return { status: mapErrorCodeToHttpStatus(parsed.code), body: parsed };
  }

  try {
    const result = await deps.repository.amendLeaseEconomics({
      id: deps.createId(),
      organizationId: parsed.data.organizationId,
      leaseId: parsed.data.leaseId,
      effectiveDate: parsed.data.effectiveDate,
      monthlyRentAmount: parsed.data.monthlyRentAmount,
      note: parsed.data.note ?? null,
      createdByUserId: sessionResult.data.userId
    });

    await logOperatorAuditEvent({
      session: sessionResult.data,
      actionKey: "operations.lease.economics_amended",
      entityType: "lease",
      entityId: result.lease.id,
      metadata: {
        termId: result.term.id,
        effectiveDate: result.term.effectiveDate,
        monthlyRentAmount: result.term.monthlyRentAmount,
        leaseMonthlyRentAmount: result.lease.monthlyRentAmount
      }
    });

    return {
      status: 201,
      body: {
        success: true,
        data: {
          term: result.term,
          lease: result.lease,
          monthlyRentPolicy: "latest_term_by_effective_date"
        }
      }
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === "LEASE_NOT_FOUND") {
      return {
        status: 404,
        body: { success: false, code: "NOT_FOUND", error: "Lease not found" }
      };
    }
    if (message === "LEASE_ECONOMIC_TERM_EFFECTIVE_DATE_EXISTS") {
      return {
        status: 409,
        body: {
          success: false,
          code: "CONFLICT",
          error: "A rent term already exists for this effective date"
        }
      };
    }
    if (message === "LEASE_ECONOMIC_TERMS_SCHEMA_NOT_READY") {
      return {
        status: 503,
        body: {
          success: false,
          code: "INTERNAL_ERROR",
          error:
            "Lease economic amend requires migration 0077 (apply before deploy). Contact platform ops."
        }
      };
    }
    throw error;
  }
}
