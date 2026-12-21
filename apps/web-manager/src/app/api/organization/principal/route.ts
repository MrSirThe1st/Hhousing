import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../../api/shared";
import { logOperatorAuditEvent } from "../../../../api/audit-log";
import { createAuthRepo, createRepositoryFromEnv, jsonResponse, parseJsonBody } from "../../shared";
import { isAccountOwner } from "../../../../lib/operator-context";
import { isOfficialOrganizationKind } from "@hhousing/domain";
import { z } from "zod";

const schema = z.object({
  userId: z.string().min(1)
});

export async function POST(request: Request): Promise<Response> {
  const access = requireOperatorSession(await extractAuthSessionFromCookies());
  if (!access.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(access.code), access);
  }

  if (!(await isAccountOwner(access.data))) {
    return jsonResponse(403, {
      success: false,
      code: "FORBIDDEN",
      error: "Only the organization principal can transfer ownership"
    });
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

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse(400, {
      success: false,
      code: "VALIDATION_ERROR",
      error: parsed.error.issues[0]?.message ?? "userId is required"
    });
  }

  const nextPrincipalUserId = parsed.data.userId.trim();
  if (!nextPrincipalUserId) {
    return jsonResponse(400, {
      success: false,
      code: "VALIDATION_ERROR",
      error: "userId is required"
    });
  }

  if (nextPrincipalUserId === access.data.userId) {
    return jsonResponse(400, {
      success: false,
      code: "VALIDATION_ERROR",
      error: "The current principal is already the organization owner"
    });
  }

  const membership = await createAuthRepo().getMembershipByUserAndOrg(
    nextPrincipalUserId,
    access.data.organizationId
  );
  if (!membership || membership.role !== "operator" || membership.status !== "active") {
    return jsonResponse(400, {
      success: false,
      code: "VALIDATION_ERROR",
      error: "The new principal must be an active operator of this organization"
    });
  }

  const repositoryResult = createRepositoryFromEnv();
  if (!repositoryResult.success) {
    return jsonResponse(500, repositoryResult);
  }

  const currentOrganization = await repositoryResult.data.getOrganizationById(access.data.organizationId);
  if (currentOrganization && isOfficialOrganizationKind(currentOrganization.orgKind)) {
    return jsonResponse(409, {
      success: false,
      code: "CONFLICT",
      error: "Official organization ownership is transferred through principal designation"
    });
  }

  try {
    const organization = await repositoryResult.data.transferOrganizationPrincipal(
      access.data.organizationId,
      nextPrincipalUserId
    );
    if (!organization) {
      return jsonResponse(404, {
        success: false,
        code: "NOT_FOUND",
        error: "Organization not found"
      });
    }

    await logOperatorAuditEvent({
      organizationId: access.data.organizationId,
      actorMemberId:
        access.data.memberships.find((item) => item.organizationId === access.data.organizationId)?.id
        ?? null,
      actionKey: "operations.organization.principal_transferred",
      entityType: "organization",
      entityId: organization.id,
      metadata: { nextPrincipalUserId }
    });

    return jsonResponse(200, { success: true, data: { organization } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "OFFICIAL_ORGANIZATION_PRINCIPAL_TRANSFER_DENIED") {
      return jsonResponse(409, {
        success: false,
        code: "CONFLICT",
        error: "Official organization ownership is transferred through principal designation"
      });
    }
    if (message === "ORGANIZATION_PRINCIPAL_MEMBERSHIP_INVALID") {
      return jsonResponse(400, {
        success: false,
        code: "VALIDATION_ERROR",
        error: "The new principal must belong to this organization"
      });
    }
    console.error("Failed to transfer organization principal", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to transfer organization principal"
    });
  }
}
