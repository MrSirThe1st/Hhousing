import { randomUUID } from "crypto";
import { z } from "zod";
import type { ApiResult, AuthSession } from "@hhousing/api-contracts";
import type {
  BrandResellerRepository,
  FulfillProvisioningRequestResult
} from "@hhousing/data-access";
import type { ProvisioningRequest } from "@hhousing/domain";
import { mapErrorCodeToHttpStatus, requirePlatformAdminSession } from "../shared";

export interface PlatformProvisioningDeps {
  brandResellerRepository: BrandResellerRepository;
  createId?: () => string;
  createPlatformAuditLog: (input: {
    id: string;
    actorUserId: string;
    actionKey: string;
    entityType: string;
    entityId: string | null;
    metadata: Record<string, unknown>;
  }) => Promise<unknown>;
}

type HandlerResult<T> = { status: number; body: ApiResult<T> };

const fulfillSchema = z.object({
  adminUserId: z.string().uuid(),
  organizationId: z.string().trim().min(1).optional(),
  membershipId: z.string().trim().min(1).optional(),
  subscriptionId: z.string().trim().min(1).optional()
});

const grantResellerAdminSchema = z.object({
  userId: z.string().uuid(),
  resellerId: z.string().trim().min(1)
});

export async function listPendingProvisioningRequests(
  session: AuthSession | null,
  deps: PlatformProvisioningDeps
): Promise<HandlerResult<ProvisioningRequest[]>> {
  const access = requirePlatformAdminSession(session);
  if (!access.success) {
    return { status: mapErrorCodeToHttpStatus(access.code), body: access };
  }

  const rows = await deps.brandResellerRepository.listProvisioningRequests({
    statuses: ["requested", "approved_commercial", "provisioning"],
    limit: 200
  });
  return { status: 200, body: { success: true, data: rows } };
}

export async function fulfillProvisioningRequestHandler(
  session: AuthSession | null,
  requestId: string,
  body: unknown,
  deps: PlatformProvisioningDeps
): Promise<HandlerResult<FulfillProvisioningRequestResult>> {
  const access = requirePlatformAdminSession(session);
  if (!access.success) {
    return { status: mapErrorCodeToHttpStatus(access.code), body: access };
  }

  const parsed = fulfillSchema.safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        success: false,
        code: "VALIDATION_ERROR",
        error: parsed.error.issues[0]?.message ?? "Invalid fulfill payload"
      }
    };
  }

  const createId = deps.createId ?? (() => randomUUID());

  try {
    const result = await deps.brandResellerRepository.fulfillProvisioningRequest({
      requestId,
      activatedByUserId: access.data.userId,
      adminUserId: parsed.data.adminUserId,
      organizationId: parsed.data.organizationId ?? createId(),
      membershipId: parsed.data.membershipId ?? createId(),
      subscriptionId: parsed.data.subscriptionId ?? createId()
    });

    await deps.createPlatformAuditLog({
      id: randomUUID(),
      actorUserId: access.data.userId,
      actionKey: result.alreadyActivated
        ? "provisioning.fulfill.idempotent"
        : "provisioning.fulfill",
      entityType: "provisioning_request",
      entityId: requestId,
      metadata: {
        organizationId: result.organization.id,
        resellerId: result.request.resellerId,
        alreadyActivated: result.alreadyActivated
      }
    });

    return { status: 200, body: { success: true, data: result } };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === "PROVISIONING_REQUEST_NOT_FOUND") {
      return {
        status: 404,
        body: { success: false, code: "NOT_FOUND", error: "Provisioning request not found" }
      };
    }
    if (message === "PROVISIONING_REQUEST_NOT_FULFILLABLE") {
      return {
        status: 400,
        body: {
          success: false,
          code: "VALIDATION_ERROR",
          error: "Provisioning request is not fulfillable"
        }
      };
    }
    if (message === "ORGANIZATION_ALREADY_EXISTS") {
      return {
        status: 409,
        body: {
          success: false,
          code: "CONFLICT",
          error: "An organization with this name already exists"
        }
      };
    }
    if (message === "PROVISIONING_IDEMPOTENT_ADMIN_MISMATCH") {
      return {
        status: 409,
        body: {
          success: false,
          code: "CONFLICT",
          error: "Provisioning already activated for a different admin user"
        }
      };
    }
    throw error;
  }
}

export async function grantResellerAdminHandler(
  session: AuthSession | null,
  body: unknown,
  deps: PlatformProvisioningDeps
): Promise<
  HandlerResult<{ userId: string; resellerId: string; brandId: string }>
> {
  const access = requirePlatformAdminSession(session);
  if (!access.success) {
    return { status: mapErrorCodeToHttpStatus(access.code), body: access };
  }

  const parsed = grantResellerAdminSchema.safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        success: false,
        code: "VALIDATION_ERROR",
        error: parsed.error.issues[0]?.message ?? "Invalid grant payload"
      }
    };
  }

  try {
    const granted = await deps.brandResellerRepository.grantResellerAdmin({
      userId: parsed.data.userId,
      resellerId: parsed.data.resellerId,
      createdByUserId: access.data.userId
    });

    await deps.createPlatformAuditLog({
      id: randomUUID(),
      actorUserId: access.data.userId,
      actionKey: "reseller_admin.grant",
      entityType: "reseller_admin",
      entityId: parsed.data.userId,
      metadata: { resellerId: parsed.data.resellerId, brandId: granted.brandId }
    });

    return {
      status: 200,
      body: {
        success: true,
        data: {
          userId: parsed.data.userId,
          resellerId: granted.resellerId,
          brandId: granted.brandId
        }
      }
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === "RESELLER_NOT_FOUND" || message === "RESELLER_NOT_ACTIVE") {
      return {
        status: 404,
        body: { success: false, code: "NOT_FOUND", error: "Reseller not found or inactive" }
      };
    }
    throw error;
  }
}
