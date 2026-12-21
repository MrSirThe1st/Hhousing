import type {
  ApiResult,
  AuthSession,
  CreatePropertyOutput
} from "@hhousing/api-contracts";
import { Permission, parseCreatePropertyInput } from "@hhousing/api-contracts";
import type { OrganizationPropertyUnitRepository } from "@hhousing/data-access";
import { requirePermission, type TeamPermissionRepository } from "../organizations/permissions";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../shared";
import { expandMixedUseUnitGroups } from "../../lib/mixed-use-unit-groups";
import { logOperatorAuditEvent } from "../audit-log";

export interface CreatePropertyRequest {
  body: unknown;
  session: AuthSession | null;
}

export interface CreatePropertyResponse {
  status: number;
  body: ApiResult<CreatePropertyOutput>;
}

export interface CreatePropertyDeps {
  repository: OrganizationPropertyUnitRepository;
  teamFunctionsRepository: TeamPermissionRepository;
  createId: (prefix: string) => string;
}

function buildUnitNumber(propertyName: string, index: number, propertyType: "single_unit" | "multi_unit"): string {
  if (propertyType === "single_unit") {
    return propertyName.trim();
  }

  return `${propertyName.trim()} - Unite ${index + 1}`;
}

export async function createProperty(
  request: CreatePropertyRequest,
  deps: CreatePropertyDeps
): Promise<CreatePropertyResponse> {
  const sessionResult = requireOperatorSession(request.session);
  if (!sessionResult.success) {
    return {
      status: mapErrorCodeToHttpStatus(sessionResult.code),
      body: sessionResult
    };
  }

  const permissionResult = await requirePermission(
    sessionResult.data,
    Permission.MANAGE_PROPERTIES,
    deps.teamFunctionsRepository,
    true
  );
  if (!permissionResult.success) {
    return {
      status: mapErrorCodeToHttpStatus(permissionResult.code),
      body: permissionResult
    };
  }

  const parsed = parseCreatePropertyInput(request.body);
  if (!parsed.success) {
    return {
      status: mapErrorCodeToHttpStatus(parsed.code),
      body: parsed
    };
  }

  if (parsed.data.organizationId !== sessionResult.data.organizationId) {
    return {
      status: 403,
      body: {
        success: false,
        code: "FORBIDDEN",
        error: "Organization mismatch"
      }
    };
  }

  const owner = await deps.repository.getOwnerById(parsed.data.ownerId, sessionResult.data.organizationId);
  if (!owner) {
    return {
      status: 404,
      body: {
        success: false,
        code: "NOT_FOUND",
        error: "Owner not found"
      }
    };
  }

  const propertyId = deps.createId("prp");
  const unitGroups = parsed.data.unitTemplates ?? [];
  const units = unitGroups.length > 0
    ? expandMixedUseUnitGroups(unitGroups).map((unit) => ({
        id: deps.createId("unt"),
        organizationId: parsed.data.organizationId,
        propertyId,
        floorNumber: unit.floorNumber,
        unitNumber: unit.unitNumber,
        monthlyRentAmount: unit.monthlyRentAmount,
        depositAmount: unit.depositAmount,
        currencyCode: unit.currencyCode,
        bedroomCount: unit.bedroomCount,
        bathroomCount: unit.bathroomCount,
        sizeSqm: unit.sizeSqm,
        amenities: unit.amenities,
        features: unit.features,
        useClass: unit.useClass
      }))
    : Array.from(
        {
          length: parsed.data.propertyType === "multi_unit"
            ? (parsed.data.unitTemplate?.unitCount ?? 1) * (parsed.data.unitTemplate?.floors?.length ?? 1)
            : 1
        },
        (_, index) => ({
          id: deps.createId("unt"),
          organizationId: parsed.data.organizationId,
          propertyId,
          floorNumber: parsed.data.unitTemplate?.floors?.[Math.floor(index / (parsed.data.unitTemplate.unitCount ?? 1))],
          unitNumber: buildUnitNumber(parsed.data.name, index, parsed.data.propertyType),
          monthlyRentAmount: parsed.data.unitTemplate!.monthlyRentAmount,
          depositAmount: parsed.data.unitTemplate!.depositAmount,
          currencyCode: parsed.data.unitTemplate!.currencyCode,
          bedroomCount: parsed.data.unitTemplate!.bedroomCount ?? null,
          bathroomCount: parsed.data.unitTemplate!.bathroomCount ?? null,
          sizeSqm: parsed.data.unitTemplate!.sizeSqm ?? null,
          amenities: parsed.data.unitTemplate!.amenities ?? [],
          features: parsed.data.unitTemplate!.features ?? [],
          useClass: parsed.data.unitTemplate!.useClass
        })
      );

  const unitNumbers = units.map((unit) => unit.unitNumber);
  if (new Set(unitNumbers).size !== unitNumbers.length) {
    return {
      status: 400,
      body: {
        success: false,
        code: "VALIDATION_ERROR",
        error: "Generated unit numbers must be unique"
      }
    };
  }

  const createResult = await deps.repository.createPropertyWithUnits({
    property: {
      id: propertyId,
      organizationId: parsed.data.organizationId,
      name: parsed.data.name,
      address: parsed.data.address,
      city: parsed.data.city,
      countryCode: parsed.data.countryCode,
      ownerId: owner.id,
      propertyType: parsed.data.propertyType,
      useClass: parsed.data.useClass,
      upperFloorCount: parsed.data.upperFloorCount,
      yearBuilt: parsed.data.yearBuilt ?? null,
      photoUrls: parsed.data.photoUrls ?? [],
      ownerName: owner.name,
      ownerType: owner.ownerType
    },
    units
  });

  await logOperatorAuditEvent({
    session: sessionResult.data,
    actionKey: "operations.property.created",
    entityType: "property",
    entityId: createResult.property.id,
    metadata: {
      ownerId: createResult.property.ownerId,
      propertyType: createResult.property.propertyType,
      unitCount: createResult.units.length,
      city: createResult.property.city
    }
  });

  return {
    status: 201,
    body: {
      success: true,
      data: {
        property: createResult.property,
        units: createResult.units
      }
    }
  };
}
