import type {
  ApiResult,
  AuthSession,
  CreateOrganizationOutput
} from "@hhousing/api-contracts";
import {
  parseCreateOrganizationInput
} from "@hhousing/api-contracts";
import type { OrganizationPropertyUnitRepository } from "@hhousing/data-access";
import { logOperatorAuditEvent } from "../audit-log";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../shared";

export interface CreateOrganizationRequest {
  body: unknown;
  session: AuthSession | null;
}

export interface CreateOrganizationResponse {
  status: number;
  body: ApiResult<CreateOrganizationOutput>;
}

export interface CreateOrganizationDeps {
  repository: OrganizationPropertyUnitRepository;
  createId: () => string;
}

export async function createOrganization(
  request: CreateOrganizationRequest,
  deps: CreateOrganizationDeps
): Promise<CreateOrganizationResponse> {
  const sessionResult = requireOperatorSession(request.session);
  if (!sessionResult.success) {
    return {
      status: mapErrorCodeToHttpStatus(sessionResult.code),
      body: sessionResult
    };
  }

  const parsed = parseCreateOrganizationInput(request.body);
  if (!parsed.success) {
    return {
      status: mapErrorCodeToHttpStatus(parsed.code),
      body: parsed
    };
  }

  try {
    const organization = await deps.repository.createOrganization({
      id: deps.createId(),
      name: parsed.data.name,
      principalUserId: sessionResult.data.userId,
      membershipId: deps.createId()
    });

    await logOperatorAuditEvent({
      organizationId: organization.id,
      actorMemberId: null,
      actionKey: "operations.organization.created",
      entityType: "organization",
      entityId: organization.id,
      metadata: {
        name: organization.name,
        creatorUserId: sessionResult.data.userId
      }
    });

    return {
      status: 201,
      body: {
        success: true,
        data: {
          organization
        }
      }
    };
  } catch (error) {
    if (error instanceof Error && error.message === "ORGANIZATION_ALREADY_EXISTS") {
      return {
        status: 400,
        body: {
          success: false,
          code: "VALIDATION_ERROR",
          error: "Une organisation avec ce nom existe déjà."
        }
      };
    }
    throw error;
  }
}
