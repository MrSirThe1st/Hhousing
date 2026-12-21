import { z } from "zod";
import type { ApiResult } from "@hhousing/api-contracts";
import { Permission } from "@hhousing/api-contracts";
import { logOperatorAuditEvent } from "../../../../api/audit-log";
import { requirePermission } from "../../../../api/organizations/permissions";
import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import { getScopedPortfolioData } from "../../../../lib/operator-scope-portfolio";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../../api/shared";
import { rejectIfApiPathModuleNotEntitled } from "../../../../api/entitlements/require-module-entitlement";
import { createRepositoryFromEnv, createTeamFunctionsRepo, jsonResponse, parseJsonBody } from "../../shared";

type PatchUnitBody = {
  propertyId: string;
  floorNumber?: number | null;
  unitNumber: string;
  monthlyRentAmount: number;
  currencyCode: string;
  status: "vacant" | "occupied" | "inactive";
  useClass: "residential" | "retail" | null;
};

function validatePatchUnitBody(input: unknown): ApiResult<PatchUnitBody> {
  if (typeof input !== "object" || input === null) {
    return {
      success: false,
      code: "VALIDATION_ERROR",
      error: "Body must be an object"
    };
  }

  const payload = input as Record<string, unknown>;
  const floor = z.number().int().min(0).max(999).nullable().optional().safeParse(payload.floorNumber);
  if (!floor.success) {
    return { success: false, code: "VALIDATION_ERROR", error: "Étage invalide." };
  }
  const propertyId = typeof payload.propertyId === "string" ? payload.propertyId.trim() : "";
  const unitNumber = typeof payload.unitNumber === "string" ? payload.unitNumber.trim() : "";
  const monthlyRentAmount = typeof payload.monthlyRentAmount === "number" ? payload.monthlyRentAmount : Number.NaN;
  const currencyCode = typeof payload.currencyCode === "string" ? payload.currencyCode.trim().toUpperCase() : "";

  if (!propertyId || !unitNumber || !currencyCode || !Number.isFinite(monthlyRentAmount) || monthlyRentAmount <= 0) {
    return {
      success: false,
      code: "VALIDATION_ERROR",
      error: "propertyId, unitNumber, monthlyRentAmount, currencyCode are required"
    };
  }

  if (currencyCode.length !== 3) {
    return {
      success: false,
      code: "VALIDATION_ERROR",
      error: "currencyCode must be a 3-letter ISO code"
    };
  }

  if (typeof payload.status !== "string" || !["vacant", "occupied", "inactive"].includes(payload.status)) {
    return {
      success: false,
      code: "VALIDATION_ERROR",
      error: "status must be one of: vacant, occupied, inactive"
    };
  }

  const useClass = payload.useClass === undefined
    ? null
    : payload.useClass === "residential" || payload.useClass === "retail"
      ? payload.useClass
      : "invalid";
  if (useClass === "invalid") {
    return {
      success: false,
      code: "VALIDATION_ERROR",
      error: "useClass must be residential or retail"
    };
  }

  return {
    success: true,
    data: {
      floorNumber: floor.data,
      propertyId,
      unitNumber,
      monthlyRentAmount,
      currencyCode,
      status: payload.status as "vacant" | "occupied" | "inactive",
      useClass
    }
  };
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  const { id } = await params;
  const session = await extractAuthSessionFromCookies();
  const access = requireOperatorSession(session);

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

  const repositoryResult = createRepositoryFromEnv();
  if (!repositoryResult.success) {
    return jsonResponse(500, repositoryResult);
  }

  try {
    const unit = await repositoryResult.data.getUnitById(id, access.data.organizationId);

    if (!unit) {
      return jsonResponse(404, {
        success: false,
        code: "NOT_FOUND",
        error: "Unit not found"
      });
    }

    const scopedPortfolio = await getScopedPortfolioData(access.data);
    if (!scopedPortfolio.unitIds.has(unit.id)) {
      return jsonResponse(404, {
        success: false,
        code: "NOT_FOUND",
        error: "Unit not found"
      });
    }

    return jsonResponse(200, {
      success: true,
      data: unit
    });
  } catch (error) {
    console.error("Failed to fetch unit", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to fetch unit"
    });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  const { id } = await params;
  const session = await extractAuthSessionFromCookies();
  const access = requireOperatorSession(session);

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
    Permission.MANAGE_PROPERTIES,
    createTeamFunctionsRepo(),
    true
  );
  if (!permissionResult.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(permissionResult.code), permissionResult);
  }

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

  const repositoryResult = createRepositoryFromEnv();
  if (!repositoryResult.success) {
    return jsonResponse(500, repositoryResult);
  }

  const parsed = validatePatchUnitBody(body);
  if (!parsed.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(parsed.code), parsed);
  }

  try {
    const existingUnit = await repositoryResult.data.getUnitById(id, access.data.organizationId);
    if (!existingUnit) {
      return jsonResponse(404, {
        success: false,
        code: "NOT_FOUND",
        error: "Unit not found"
      });
    }

    const scopedPortfolio = await getScopedPortfolioData(access.data);
    if (!scopedPortfolio.unitIds.has(existingUnit.id) || !scopedPortfolio.propertyIds.has(parsed.data.propertyId)) {
      return jsonResponse(404, {
        success: false,
        code: "NOT_FOUND",
        error: "Unit not found"
      });
    }

    if (parsed.data.floorNumber != null) {
      const property = scopedPortfolio.properties.find(item => item.property.id === existingUnit.propertyId)?.property;
      if (property?.upperFloorCount == null || parsed.data.floorNumber > property.upperFloorCount) {
        return jsonResponse(400, { success: false, code: "VALIDATION_ERROR", error: "Cet étage ne fait pas partie de l’immeuble." });
      }
    }

    const unit = await repositoryResult.data.updateUnit({
      id,
      organizationId: access.data.organizationId,
      propertyId: parsed.data.propertyId,
      floorNumber: parsed.data.floorNumber,
      unitNumber: parsed.data.unitNumber,
      monthlyRentAmount: parsed.data.monthlyRentAmount,
      currencyCode: parsed.data.currencyCode,
      status: parsed.data.status,
      useClass: parsed.data.useClass ?? existingUnit.useClass
    });

    if (!unit) {
      return jsonResponse(404, {
        success: false,
        code: "NOT_FOUND",
        error: "Unit not found"
      });
    }

    await logOperatorAuditEvent({
      organizationId: access.data.organizationId,
      actorMemberId: access.data.memberships.find((membership) => membership.organizationId === access.data.organizationId)?.id ?? null,
      actionKey: "operations.unit.updated",
      entityType: "unit",
      entityId: unit.id,
      metadata: {
        propertyId: unit.propertyId,
        status: unit.status
      }
    });

    return jsonResponse(200, {
      success: true,
      data: unit
    });
  } catch (error) {
    if (error instanceof Error && error.message === "FLOOR_SCHEMA_NOT_READY") {
      return jsonResponse(503, { success: false, code: "SERVICE_UNAVAILABLE", error: "La gestion des étages nécessite la migration 0094." });
    }
    if (error instanceof Error && ["ASSIGNED_UNIT_FLOOR", "INVALID_UNIT_FLOOR"].includes(error.message)) {
      return jsonResponse(400, { success: false, code: "VALIDATION_ERROR", error: "Cet étage ne fait pas partie de l’immeuble." });
    }
    if (error instanceof Error && error.message === "USE_CLASS_SCHEMA_NOT_READY") {
      return jsonResponse(503, {
        success: false,
        code: "SERVICE_UNAVAILABLE",
        error: "L'usage du logement nécessite la migration 0085, qui n'est pas encore appliquée."
      });
    }
    console.error("Failed to update unit", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to update unit"
    });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  const { id } = await params;
  const session = await extractAuthSessionFromCookies();
  const access = requireOperatorSession(session);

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
    Permission.MANAGE_PROPERTIES,
    createTeamFunctionsRepo(),
    true
  );
  if (!permissionResult.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(permissionResult.code), permissionResult);
  }

  const repositoryResult = createRepositoryFromEnv();
  if (!repositoryResult.success) {
    return jsonResponse(500, repositoryResult);
  }

  try {
    const unit = await repositoryResult.data.getUnitById(id, access.data.organizationId);
    if (!unit) {
      return jsonResponse(404, {
        success: false,
        code: "NOT_FOUND",
        error: "Unit not found"
      });
    }

    const scopedPortfolio = await getScopedPortfolioData(access.data);
    if (!scopedPortfolio.unitIds.has(unit.id)) {
      return jsonResponse(404, {
        success: false,
        code: "NOT_FOUND",
        error: "Unit not found"
      });
    }

    const deleted = await repositoryResult.data.deleteUnit(id, access.data.organizationId);

    if (!deleted) {
      return jsonResponse(404, {
        success: false,
        code: "NOT_FOUND",
        error: "Unit not found"
      });
    }

    await logOperatorAuditEvent({
      organizationId: access.data.organizationId,
      actorMemberId: access.data.memberships.find((membership) => membership.organizationId === access.data.organizationId)?.id ?? null,
      actionKey: "operations.unit.deleted",
      entityType: "unit",
      entityId: id,
      metadata: {}
    });

    return jsonResponse(200, {
      success: true,
      data: { deleted: true }
    });
  } catch (error) {
    console.error("Failed to delete unit", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to delete unit"
    });
  }
}
