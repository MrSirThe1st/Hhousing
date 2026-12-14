import { Permission, updateEmailTemplateInputSchema } from "@hhousing/api-contracts";
import { logOperatorAuditEvent } from "../../../../api/audit-log";
import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import { requirePermission } from "../../../../api/organizations/permissions";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../../api/shared";
import { rejectIfApiPathModuleNotEntitled } from "../../../../api/entitlements/require-module-entitlement";
import { rejectIfIndividualExperience } from "../../../../lib/entreprise-experience-guard";
import { createEmailTemplateRepo, createTeamFunctionsRepo, jsonResponse, parseJsonBody } from "../../shared";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  const { id } = await params;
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

  const experienceDenied = await rejectIfIndividualExperience(access.data);
  if (experienceDenied !== null) {
    return experienceDenied;
  }

  const permissionResult = await requirePermission(
    access.data,
    Permission.MESSAGE_TENANTS,
    createTeamFunctionsRepo()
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

  const parsed = updateEmailTemplateInputSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse(400, {
      success: false,
      code: "VALIDATION_ERROR",
      error: parsed.error.message
    });
  }

  if (parsed.data.organizationId !== access.data.organizationId) {
    return jsonResponse(403, {
      success: false,
      code: "FORBIDDEN",
      error: "Organization mismatch"
    });
  }

  const template = await createEmailTemplateRepo().updateEmailTemplate({
    id,
    organizationId: parsed.data.organizationId,
    name: parsed.data.name,
    scenario: parsed.data.scenario,
    subject: parsed.data.subject,
    body: parsed.data.body,
    updatedByUserId: access.data.userId
  });

  if (!template) {
    return jsonResponse(404, {
      success: false,
      code: "NOT_FOUND",
      error: "Template not found"
    });
  }

  await logOperatorAuditEvent({
    organizationId: access.data.organizationId,
    actorMemberId: access.data.memberships.find((membership) => membership.organizationId === access.data.organizationId)?.id ?? null,
    actionKey: "operations.email_template.updated",
    entityType: "email_template",
    entityId: template.id,
    metadata: {
      scenario: template.scenario
    }
  });

  return jsonResponse(200, {
    success: true,
    data: template
  });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  const { id } = await params;
  const access = requireOperatorSession(await extractAuthSessionFromCookies());

  if (!access.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(access.code), access);
  }
  const entitlementDenied = await rejectIfApiPathModuleNotEntitled(
    access.data.organizationId,
    new URL(_request.url).pathname
  );
  if (entitlementDenied) {
    return jsonResponse(mapErrorCodeToHttpStatus(entitlementDenied.code), entitlementDenied);
  }

  const experienceDenied = await rejectIfIndividualExperience(access.data);
  if (experienceDenied !== null) {
    return experienceDenied;
  }

  const permissionResult = await requirePermission(
    access.data,
    Permission.MESSAGE_TENANTS,
    createTeamFunctionsRepo()
  );
  if (!permissionResult.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(permissionResult.code), permissionResult);
  }

  const repository = createEmailTemplateRepo();
  const existing = await repository.getEmailTemplateById(id, access.data.organizationId);
  if (!existing) {
    return jsonResponse(404, {
      success: false,
      code: "NOT_FOUND",
      error: "Template not found"
    });
  }

  await repository.deleteEmailTemplate(id, access.data.organizationId);

  await logOperatorAuditEvent({
    organizationId: access.data.organizationId,
    actorMemberId: access.data.memberships.find((membership) => membership.organizationId === access.data.organizationId)?.id ?? null,
    actionKey: "operations.email_template.deleted",
    entityType: "email_template",
    entityId: id,
    metadata: {
      scenario: existing.scenario
    }
  });

  return jsonResponse(200, {
    success: true,
    data: { success: true }
  });
}