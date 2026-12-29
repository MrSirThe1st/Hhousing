import type { ApiResult, AuthSession } from "@hhousing/api-contracts";
import { Permission, parseCreateMaintenanceRequestInput, parseUpdateMaintenanceRequestInput } from "@hhousing/api-contracts";
import type { MaintenanceRequestRepository, TenantLeaseRepository } from "@hhousing/data-access";
import type {
  MaintenancePriority,
  MaintenanceRequest,
  MaintenanceStatus,
  MaintenanceTimelineEvent
} from "@hhousing/domain";
import { logOperatorAuditEvent } from "../audit-log";
import { extractStorageObjectPath, MAINTENANCE_PHOTOS_BUCKET } from "../../lib/storage/documents-storage-paths";
import {
  isOrganizationScopedMaintenancePhoto,
  isOwnedOrganizationMaintenancePhoto
} from "../../lib/storage/maintenance-photo-scope";
import { requirePermission, type TeamPermissionRepository } from "../organizations/permissions";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../shared";

const MAX_PHOTO_URLS = 10;
const MAX_TITLE_LENGTH = 160;
const MAX_DESCRIPTION_LENGTH = 4000;
const PRIORITIES: readonly MaintenancePriority[] = ["low", "medium", "high", "urgent"];

export interface TenantMaintenanceRequestView {
  id: string;
  unitId: string;
  title: string;
  description: string;
  priority: MaintenancePriority;
  status: MaintenanceStatus;
  assignedToName: string | null;
  resolutionNotes: string | null;
  photoUrls: string[];
  createdAtIso: string;
  updatedAtIso: string;
}

export interface TenantMaintenanceTimelineEvent {
  id: string;
  eventType: MaintenanceTimelineEvent["eventType"];
  statusFrom: MaintenanceStatus | null;
  statusTo: MaintenanceStatus | null;
  note: string | null;
  createdAtIso: string;
}

export interface MaintenanceServiceResponse<T> {
  status: number;
  body: ApiResult<T>;
}

interface OperatorMaintenanceDeps {
  repository: MaintenanceRequestRepository;
  teamFunctionsRepository: TeamPermissionRepository;
  createId: () => string;
}

interface TenantActor {
  userId: string;
  organizationId: string;
}

function failure<T>(status: number, code: string, error: string): MaintenanceServiceResponse<T> {
  return { status, body: { success: false, code, error } };
}

export function parsePhotoUrls(value: unknown): { ok: true; urls: string[] } | { ok: false; error: string } {
  if (value === undefined || value === null) {
    return { ok: true, urls: [] };
  }

  if (!Array.isArray(value)) {
    return { ok: false, error: "Les photos doivent être une liste de liens." };
  }

  if (value.length > MAX_PHOTO_URLS) {
    return { ok: false, error: "Dix photos maximum." };
  }

  const urls: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") {
      return { ok: false, error: "Chaque photo doit être un lien." };
    }

    const url = item.trim();
    // Accept https CDN URLs (legacy) or storage object paths (private-bucket ready).
    const isHttps = url.startsWith("https://");
    const isObjectPath = !url.includes("://") && !url.startsWith("/") && url.length > 0;
    if ((!isHttps && !isObjectPath) || url.length > 2000) {
      return { ok: false, error: "Chaque photo doit être un lien https ou un chemin de fichier." };
    }

    urls.push(url);
  }

  return { ok: true, urls };
}

export function organizationScopedPhotoError(urls: string[], organizationId: string): string | null {
  for (const url of urls) {
    const objectPath = extractStorageObjectPath(url, MAINTENANCE_PHOTOS_BUCKET);
    if (!objectPath || !isOrganizationScopedMaintenancePhoto(objectPath, organizationId)) {
      return "Chaque photo doit être un fichier de cette organisation.";
    }
  }
  return null;
}

export function ownedMaintenancePhotoError(
  urls: string[],
  organizationId: string,
  userId: string
): string | null {
  for (const url of urls) {
    const objectPath = extractStorageObjectPath(url, MAINTENANCE_PHOTOS_BUCKET);
    if (!objectPath || !isOwnedOrganizationMaintenancePhoto(objectPath, organizationId, userId)) {
      return "Chaque photo doit être un fichier de cette organisation.";
    }
  }
  return null;
}

function assertTextLength(title: string, description: string): string | null {
  if (title.length > MAX_TITLE_LENGTH) {
    return "Le titre est trop long.";
  }

  if (description.length > MAX_DESCRIPTION_LENGTH) {
    return "La description est trop longue.";
  }

  return null;
}

export function toTenantMaintenanceView(request: MaintenanceRequest): TenantMaintenanceRequestView {
  return {
    id: request.id,
    unitId: request.unitId,
    title: request.title,
    description: request.description,
    priority: request.priority,
    status: request.status,
    assignedToName: request.assignedToName,
    resolutionNotes: request.resolutionNotes,
    photoUrls: request.photoUrls,
    createdAtIso: request.createdAtIso,
    updatedAtIso: request.updatedAtIso
  };
}

export function toTenantTimeline(events: MaintenanceTimelineEvent[]): TenantMaintenanceTimelineEvent[] {
  return events
    .filter((event) => event.eventType !== "internal_note_updated")
    .map((event) => ({
      id: event.id,
      eventType: event.eventType,
      statusFrom: event.statusFrom,
      statusTo: event.statusTo,
      note: event.eventType === "resolution_note_updated" ? event.note : null,
      createdAtIso: event.createdAtIso
    }));
}

export async function listOperatorMaintenanceRequests(
  session: AuthSession | null,
  deps: { repository: MaintenanceRequestRepository; teamFunctionsRepository: TeamPermissionRepository }
): Promise<MaintenanceServiceResponse<{ requests: MaintenanceRequest[] }>> {
  const sessionResult = requireOperatorSession(session);
  if (!sessionResult.success) {
    return { status: mapErrorCodeToHttpStatus(sessionResult.code), body: sessionResult };
  }

  const permissionResult = await requirePermission(
    sessionResult.data,
    Permission.VIEW_MAINTENANCE,
    deps.teamFunctionsRepository,
    false
  );
  if (!permissionResult.success) {
    return { status: 403, body: permissionResult };
  }

  const requests = await deps.repository.listMaintenanceRequests({
    organizationId: sessionResult.data.organizationId,
    limit: 50
  });

  return { status: 200, body: { success: true, data: { requests } } };
}

export async function createOperatorMaintenanceRequest(
  request: {
    session: AuthSession | null;
    body: unknown;
    unitAllowed: (unitId: string) => boolean;
    tenantAllowed: (unitId: string, tenantId: string) => boolean;
  },
  deps: OperatorMaintenanceDeps
): Promise<MaintenanceServiceResponse<MaintenanceRequest>> {
  const sessionResult = requireOperatorSession(request.session);
  if (!sessionResult.success) {
    return { status: mapErrorCodeToHttpStatus(sessionResult.code), body: sessionResult };
  }

  const permissionResult = await requirePermission(
    sessionResult.data,
    Permission.MANAGE_MAINTENANCE,
    deps.teamFunctionsRepository,
    true
  );
  if (!permissionResult.success) {
    return { status: 403, body: permissionResult };
  }

  const raw = isRecord(request.body) ? request.body : null;
  const parsed = parseCreateMaintenanceRequestInput({
    ...(raw ?? {}),
    organizationId: sessionResult.data.organizationId,
    tenantId: raw?.tenantId ?? null
  });
  if (!parsed.success) {
    return { status: mapErrorCodeToHttpStatus(parsed.code), body: parsed };
  }

  const lengthError = assertTextLength(parsed.data.title, parsed.data.description);
  if (lengthError !== null) {
    return failure(400, "VALIDATION_ERROR", lengthError);
  }

  if (!request.unitAllowed(parsed.data.unitId)) {
    return failure(404, "NOT_FOUND", "Logement introuvable.");
  }

  if (parsed.data.tenantId !== null && !request.tenantAllowed(parsed.data.unitId, parsed.data.tenantId)) {
    return failure(400, "VALIDATION_ERROR", "Ce locataire n'est pas lié à ce logement.");
  }

  const photos = parsePhotoUrls(raw?.photoUrls);
  if (!photos.ok) {
    return failure(400, "VALIDATION_ERROR", photos.error);
  }
  const photoScope = organizationScopedPhotoError(photos.urls, sessionResult.data.organizationId);
  if (photoScope !== null) {
    return failure(400, "VALIDATION_ERROR", photoScope);
  }

  const created = await deps.repository.createMaintenanceRequest({
    id: deps.createId(),
    organizationId: sessionResult.data.organizationId,
    unitId: parsed.data.unitId,
    tenantId: parsed.data.tenantId,
    title: parsed.data.title,
    description: parsed.data.description,
    priority: parsed.data.priority,
    photoUrls: photos.urls
  });

  await logOperatorAuditEvent({
    session: sessionResult.data,
    actionKey: "operations.maintenance.created",
    entityType: "maintenance_request",
    entityId: created.id,
    metadata: {
      unitId: created.unitId,
      tenantId: created.tenantId,
      priority: created.priority
    }
  });

  return { status: 201, body: { success: true, data: created } };
}

export async function getOperatorMaintenanceRequest(
  request: {
    session: AuthSession | null;
    requestId: string;
    unitAllowed: (unitId: string) => boolean;
  },
  deps: { repository: MaintenanceRequestRepository; teamFunctionsRepository: TeamPermissionRepository }
): Promise<MaintenanceServiceResponse<{ request: MaintenanceRequest; timeline: MaintenanceTimelineEvent[] }>> {
  const sessionResult = requireOperatorSession(request.session);
  if (!sessionResult.success) {
    return { status: mapErrorCodeToHttpStatus(sessionResult.code), body: sessionResult };
  }

  const permissionResult = await requirePermission(
    sessionResult.data,
    Permission.VIEW_MAINTENANCE,
    deps.teamFunctionsRepository,
    false
  );
  if (!permissionResult.success) {
    return { status: 403, body: permissionResult };
  }

  const found = await deps.repository.getMaintenanceRequestById(
    request.requestId,
    sessionResult.data.organizationId
  );
  if (!found || !request.unitAllowed(found.unitId)) {
    return failure(404, "NOT_FOUND", "Demande introuvable.");
  }

  const timeline = await deps.repository.listMaintenanceRequestTimeline(
    found.id,
    sessionResult.data.organizationId
  );

  return { status: 200, body: { success: true, data: { request: found, timeline } } };
}

export async function updateOperatorMaintenanceRequest(
  request: {
    session: AuthSession | null;
    requestId: string;
    body: unknown;
    unitAllowed: (unitId: string) => boolean;
  },
  deps: OperatorMaintenanceDeps
): Promise<MaintenanceServiceResponse<MaintenanceRequest>> {
  const sessionResult = requireOperatorSession(request.session);
  if (!sessionResult.success) {
    return { status: mapErrorCodeToHttpStatus(sessionResult.code), body: sessionResult };
  }

  const permissionResult = await requirePermission(
    sessionResult.data,
    Permission.UPDATE_MAINTENANCE_STATUS,
    deps.teamFunctionsRepository,
    true
  );
  if (!permissionResult.success) {
    return { status: 403, body: permissionResult };
  }

  const parsed = parseUpdateMaintenanceRequestInput(
    request.requestId,
    request.body,
    sessionResult.data.organizationId
  );
  if (!parsed.success) {
    return { status: mapErrorCodeToHttpStatus(parsed.code), body: parsed };
  }

  const current = await deps.repository.getMaintenanceRequestById(
    request.requestId,
    sessionResult.data.organizationId
  );
  if (!current || !request.unitAllowed(current.unitId)) {
    return failure(404, "NOT_FOUND", "Demande introuvable.");
  }

  const updated = await deps.repository.updateMaintenanceRequest(parsed.data);
  if (!updated) {
    return failure(404, "NOT_FOUND", "Demande introuvable.");
  }

  await logOperatorAuditEvent({
    session: sessionResult.data,
    actionKey: "operations.maintenance.updated",
    entityType: "maintenance_request",
    entityId: updated.id,
    metadata: {
      status: updated.status,
      assignedToName: updated.assignedToName
    }
  });

  return { status: 200, body: { success: true, data: updated } };
}

export async function listTenantMaintenanceRequests(
  actor: TenantActor,
  deps: { repository: MaintenanceRequestRepository }
): Promise<MaintenanceServiceResponse<{ requests: TenantMaintenanceRequestView[] }>> {
  const requests = await deps.repository.listMaintenanceRequestsByTenantAuthUserId(
    actor.userId,
    actor.organizationId
  );

  return {
    status: 200,
    body: { success: true, data: { requests: requests.map(toTenantMaintenanceView) } }
  };
}

export async function createTenantMaintenanceRequest(
  actor: TenantActor,
  body: unknown,
  deps: {
    repository: MaintenanceRequestRepository;
    leaseRepository: Pick<TenantLeaseRepository, "getCurrentLeaseByTenantAuthUserId">;
    createId: () => string;
  }
): Promise<MaintenanceServiceResponse<TenantMaintenanceRequestView>> {
  const raw = isRecord(body) ? body : null;
  if (raw === null) {
    return failure(400, "VALIDATION_ERROR", "Le corps de la requête est invalide.");
  }

  const title = asText(raw.title);
  const description = asText(raw.description);
  if (title === null || description === null) {
    return failure(400, "VALIDATION_ERROR", "Le titre et la description sont requis.");
  }

  const lengthError = assertTextLength(title, description);
  if (lengthError !== null) {
    return failure(400, "VALIDATION_ERROR", lengthError);
  }

  const priority = asPriority(raw.priority ?? "medium");
  if (priority === null) {
    return failure(400, "VALIDATION_ERROR", "La priorité doit être : low, medium, high ou urgent.");
  }

  const photos = parsePhotoUrls(raw.photoUrls);
  if (!photos.ok) {
    return failure(400, "VALIDATION_ERROR", photos.error);
  }
  const photoScope = ownedMaintenancePhotoError(photos.urls, actor.organizationId, actor.userId);
  if (photoScope !== null) {
    return failure(400, "VALIDATION_ERROR", photoScope);
  }

  const lease = await deps.leaseRepository.getCurrentLeaseByTenantAuthUserId(
    actor.userId,
    actor.organizationId
  );
  if (!lease) {
    return failure(409, "CONFLICT", "Aucun bail en cours. Votre bailleur doit d'abord lier votre logement.");
  }

  const created = await deps.repository.createMaintenanceRequest({
    id: deps.createId(),
    organizationId: actor.organizationId,
    unitId: lease.unitId,
    tenantId: lease.tenantId,
    title,
    description,
    priority,
    photoUrls: photos.urls
  });

  return { status: 201, body: { success: true, data: toTenantMaintenanceView(created) } };
}

export async function getTenantMaintenanceRequest(
  actor: TenantActor,
  requestId: string,
  deps: {
    repository: MaintenanceRequestRepository;
    leaseRepository: Pick<TenantLeaseRepository, "getCurrentLeaseByTenantAuthUserId">;
  }
): Promise<MaintenanceServiceResponse<{
  request: TenantMaintenanceRequestView;
  timeline: TenantMaintenanceTimelineEvent[];
}>> {
  const lease = await deps.leaseRepository.getCurrentLeaseByTenantAuthUserId(
    actor.userId,
    actor.organizationId
  );
  const found = await deps.repository.getMaintenanceRequestById(requestId, actor.organizationId);
  if (!lease || !found || found.tenantId !== lease.tenantId) {
    return failure(404, "NOT_FOUND", "Demande introuvable.");
  }

  const timeline = await deps.repository.listMaintenanceRequestTimeline(found.id, actor.organizationId);
  return {
    status: 200,
    body: {
      success: true,
      data: {
        request: toTenantMaintenanceView(found),
        timeline: toTenantTimeline(timeline)
      }
    }
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function asText(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asPriority(value: unknown): MaintenancePriority | null {
  return typeof value === "string" && PRIORITIES.includes(value as MaintenancePriority)
    ? (value as MaintenancePriority)
    : null;
}
