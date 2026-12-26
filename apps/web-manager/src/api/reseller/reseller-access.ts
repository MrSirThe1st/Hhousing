import type {
  ApiResult,
  AuthSession,
  ResellerAdminAuthSession
} from "@hhousing/api-contracts";
import type { BrandResellerRepository } from "@hhousing/data-access";
import {
  resellerAdminHasPermission,
  type ResellerAdminAssignment,
  type ResellerAdminPermission
} from "@hhousing/domain";
import { mapErrorCodeToHttpStatus, requireResellerAdminSession } from "../shared";

export type ResellerAccessResult = {
  session: ResellerAdminAuthSession;
  assignment: ResellerAdminAssignment;
};

type HandlerFailure = {
  status: number;
  body: ApiResult<never>;
};

export async function requireResellerPermission(
  session: AuthSession | null,
  deps: {
    brandResellerRepository: BrandResellerRepository;
    requestBrandId?: string | null;
  },
  permission?: ResellerAdminPermission
): Promise<{ ok: true; data: ResellerAccessResult } | { ok: false; result: HandlerFailure }> {
  const access = requireResellerAdminSession(session, {
    requestBrandId: deps.requestBrandId
  });
  if (!access.success) {
    return {
      ok: false,
      result: {
        status: mapErrorCodeToHttpStatus(access.code),
        body: access
      }
    };
  }

  const assignment = await deps.brandResellerRepository.getResellerAdminAssignment(
    access.data.userId,
    access.data.resellerId
  );
  if (!assignment || assignment.status !== "active") {
    return {
      ok: false,
      result: {
        status: 403,
        body: {
          success: false,
          code: "FORBIDDEN",
          error: "Reseller admin access required"
        }
      }
    };
  }

  if (
    permission
    && !resellerAdminHasPermission({
      isPrincipal: assignment.isPrincipal,
      permissions: assignment.permissions,
      permission
    })
  ) {
    return {
      ok: false,
      result: {
        status: 403,
        body: {
          success: false,
          code: "FORBIDDEN",
          error: "Reseller permission required"
        }
      }
    };
  }

  return { ok: true, data: { session: access.data, assignment } };
}

export async function requireAnyResellerPermission(
  session: AuthSession | null,
  deps: {
    brandResellerRepository: BrandResellerRepository;
    requestBrandId?: string | null;
  },
  permissions: readonly ResellerAdminPermission[]
): Promise<{ ok: true; data: ResellerAccessResult } | { ok: false; result: HandlerFailure }> {
  const access = await requireResellerPermission(session, deps);
  if (!access.ok) {
    return access;
  }
  const allowed = permissions.some((permission) =>
    resellerAdminHasPermission({
      isPrincipal: access.data.assignment.isPrincipal,
      permissions: access.data.assignment.permissions,
      permission
    })
  );
  if (!allowed) {
    return {
      ok: false,
      result: {
        status: 403,
        body: {
          success: false,
          code: "FORBIDDEN",
          error: "Reseller permission required"
        }
      }
    };
  }
  return access;
}
