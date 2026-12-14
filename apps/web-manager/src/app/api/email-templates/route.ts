import { Permission, createEmailTemplateInputSchema, type EmailTemplateView } from "@hhousing/api-contracts";
import { logOperatorAuditEvent } from "../../../api/audit-log";
import { extractAuthSessionFromCookies } from "../../../auth/session-adapter";
import { requirePermission } from "../../../api/organizations/permissions";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../api/shared";
import { rejectIfApiPathModuleNotEntitled } from "../../../api/entitlements/require-module-entitlement";
import { BUILTIN_EMAIL_TEMPLATES } from "../../../lib/email/template-catalog";
import { rejectIfIndividualExperience } from "../../../lib/entreprise-experience-guard";
import { createEmailTemplateRepo, createId, createTeamFunctionsRepo, jsonResponse, parseJsonBody } from "../shared";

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

  const templates = await createEmailTemplateRepo().listEmailTemplates(access.data.organizationId);
  const customTemplates: EmailTemplateView[] = templates.map((template) => ({
    id: template.id,
    name: template.name,
    scenario: template.scenario,
    subject: template.subject,
    body: template.body,
    source: "custom",
    createdAtIso: template.createdAtIso,
    updatedAtIso: template.updatedAtIso
  }));

  return jsonResponse(200, {
    success: true,
    data: {
      templates: [...BUILTIN_EMAIL_TEMPLATES, ...customTemplates]
    }
  });
}

export async function POST(request: Request): Promise<Response> {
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

  const parsed = createEmailTemplateInputSchema.safeParse(body);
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

  const template = await createEmailTemplateRepo().createEmailTemplate({
    id: createId("tpl"),
    organizationId: parsed.data.organizationId,
    name: parsed.data.name,
    scenario: parsed.data.scenario,
    subject: parsed.data.subject,
    body: parsed.data.body,
    createdByUserId: access.data.userId,
    updatedByUserId: access.data.userId
  });

  await logOperatorAuditEvent({
    organizationId: access.data.organizationId,
    actorMemberId: access.data.memberships.find((membership) => membership.organizationId === access.data.organizationId)?.id ?? null,
    actionKey: "operations.email_template.created",
    entityType: "email_template",
    entityId: template.id,
    metadata: {
      scenario: template.scenario
    }
  });

  return jsonResponse(201, {
    success: true,
    data: template
  });
}