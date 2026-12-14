import { parseCreateCalendarEventInput } from "@hhousing/api-contracts";
import { logOperatorAuditEvent } from "../../../api/audit-log";
import { rejectIfModuleNotEntitled } from "../../../api/entitlements/require-module-entitlement";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../api/shared";
import { extractAuthSessionFromCookies } from "../../../auth/session-adapter";
import { rejectIfIndividualExperience } from "../../../lib/entreprise-experience-guard";
import { rejectIfV1FeatureDeferred } from "../../../lib/v1-deferred-feature-guard";
import { filterCalendarEventsByScope, getScopedPortfolioData } from "../../../lib/operator-scope-portfolio";
import { validateWorkflowEntitySelection } from "../../../lib/workflow-entity-validation";
import { createCalendarEventRepo, createId, jsonResponse, parseJsonBody } from "../shared";

export async function GET(): Promise<Response> {
  const access = requireOperatorSession(await extractAuthSessionFromCookies());
  if (!access.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(access.code), access);
  }
  const session = access.data;

  const entitlementDenied = await rejectIfModuleNotEntitled(
    session.organizationId,
    "tasks_comms"
  );
  if (entitlementDenied) {
    return jsonResponse(mapErrorCodeToHttpStatus(entitlementDenied.code), entitlementDenied);
  }

  const experienceDenied = await rejectIfIndividualExperience(session);
  if (experienceDenied !== null) {
    return experienceDenied;
  }
  const deferred = rejectIfV1FeatureDeferred("tasksCalendar");
  if (deferred !== null) {
    return jsonResponse(403, deferred);
  }

  const [events, scopedPortfolio] = await Promise.all([
    createCalendarEventRepo().listCalendarEvents({ organizationId: session.organizationId }),
    getScopedPortfolioData(session)
  ]);

  return jsonResponse(200, {
    success: true,
    data: {
      events: filterCalendarEventsByScope(events, scopedPortfolio)
    }
  });
}

export async function POST(request: Request): Promise<Response> {
  const access = requireOperatorSession(await extractAuthSessionFromCookies());
  if (!access.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(access.code), access);
  }
  const session = access.data;

  const entitlementDenied = await rejectIfModuleNotEntitled(
    session.organizationId,
    "tasks_comms"
  );
  if (entitlementDenied) {
    return jsonResponse(mapErrorCodeToHttpStatus(entitlementDenied.code), entitlementDenied);
  }

  const experienceDenied = await rejectIfIndividualExperience(session);
  if (experienceDenied !== null) {
    return experienceDenied;
  }
  const deferred = rejectIfV1FeatureDeferred("tasksCalendar");
  if (deferred !== null) {
    return jsonResponse(403, deferred);
  }

  let body: unknown;
  try {
    body = await parseJsonBody(request);
  } catch {
    return jsonResponse(400, { success: false, code: "VALIDATION_ERROR", error: "Body must be valid JSON" });
  }

  const parsed = parseCreateCalendarEventInput(body);
  if (!parsed.success) {
    return jsonResponse(400, parsed);
  }

  if (parsed.data.organizationId !== session.organizationId) {
    return jsonResponse(403, { success: false, code: "FORBIDDEN", error: "Organization mismatch" });
  }

  const validation = await validateWorkflowEntitySelection(session, parsed.data);
  if (!validation.ok) {
    return jsonResponse(validation.status ?? 400, {
      success: false,
      code: validation.code ?? "VALIDATION_ERROR",
      error: validation.error ?? "Invalid workflow relation"
    });
  }

  const created = await createCalendarEventRepo().createCalendarEvent({
    id: createId("evt"),
    organizationId: parsed.data.organizationId,
    title: parsed.data.title,
    description: parsed.data.description,
    startAtIso: parsed.data.startAtIso,
    endAtIso: parsed.data.endAtIso,
    eventType: parsed.data.eventType,
    status: parsed.data.status,
    assignedUserId: parsed.data.assignedUserId ?? session.userId,
    relatedEntityType: parsed.data.relatedEntityType,
    relatedEntityId: parsed.data.relatedEntityId,
    propertyId: parsed.data.propertyId,
    unitId: parsed.data.unitId,
    leaseId: parsed.data.leaseId,
    tenantId: parsed.data.tenantId
  });

  await logOperatorAuditEvent({
    organizationId: session.organizationId,
    actorMemberId: session.memberships.find((membership) => membership.organizationId === session.organizationId)?.id ?? null,
    actionKey: "operations.calendar_event.created",
    entityType: "calendar_event",
    entityId: created.id,
    metadata: {
      eventType: created.eventType,
      status: created.status
    }
  });

  return jsonResponse(201, { success: true, data: created });
}