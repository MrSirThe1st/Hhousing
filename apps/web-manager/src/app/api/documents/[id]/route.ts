import { Permission } from "@hhousing/api-contracts";
import { z } from "zod";
import { deleteDocument } from "../../../../api";
import { logOperatorAuditEvent } from "../../../../api/audit-log";
import { requirePermission } from "../../../../api/organizations/permissions";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../../api/shared";
import { rejectIfApiPathModuleNotEntitled } from "../../../../api/entitlements/require-module-entitlement";
import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import { isWorkspaceDocumentKey } from "../../../../lib/document-workspace";
import { getScopedPortfolioData, isDocumentAttachmentInScope } from "../../../../lib/operator-scope-portfolio";
import { createDocumentRepo, createTeamFunctionsRepo, jsonResponse } from "../../shared";

type Context = { params: Promise<{ id: string }> };
const notFound = () => jsonResponse(404, { success: false, code: "NOT_FOUND", error: "Document introuvable." });
const conflict = () => jsonResponse(409, {
  success: false, code: "CONFLICT", error: "Le document a changé. Actualisez la page, puis réessayez."
});
const fileSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  fileUrl: z.string().min(1).max(512),
  fileSize: z.number().int().positive(),
  mimeType: z.string().min(1).max(255)
}).strict();
const metadataSchema = z.object({
  title: z.string().trim().min(1).max(180),
  description: z.string().trim().max(2000).nullable(),
  expiresOn: z.iso.date().nullable(),
  documentType: z.enum(["lease_agreement", "receipt", "notice", "id", "contract", "other"]),
  attachmentType: z.enum(["property", "unit", "tenant", "lease", "owner"]).nullable(),
  attachmentId: z.string().min(1).max(128).nullable()
}).strict().refine(data => (data.attachmentType === null) === (data.attachmentId === null));

const changeSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("edit"), metadata: metadataSchema }).strict(),
  z.object({ action: z.literal("archive") }).strict(),
  z.object({ action: z.literal("restore") }).strict(),
  z.object({ action: z.literal("version"), file: fileSchema }).strict()
]);

async function findDocument(request: Request, context: Context, permission: Permission) {
  const access = requireOperatorSession(await extractAuthSessionFromCookies());
  if (!access.success) return jsonResponse(mapErrorCodeToHttpStatus(access.code), access);
  const session = access.data;
  const entitlement = await rejectIfApiPathModuleNotEntitled(session.organizationId, new URL(request.url).pathname);
  if (entitlement) return jsonResponse(mapErrorCodeToHttpStatus(entitlement.code), entitlement);
  const functions = createTeamFunctionsRepo();
  const allowed = await requirePermission(session, permission, functions);
  if (!allowed.success) return jsonResponse(mapErrorCodeToHttpStatus(allowed.code), allowed);

  const { id } = await context.params;
  const repository = createDocumentRepo();
  const document = await repository.getDocumentById(id, session.organizationId);
  if (!document || document.organizationId !== session.organizationId) return notFound();
  const scoped = await getScopedPortfolioData(session);
  if (!isDocumentAttachmentInScope(document.attachmentType, document.attachmentId, scoped)) return notFound();
  return { document, repository, session, scoped, functions };
}

export async function GET(request: Request, context: Context): Promise<Response> {
  const result = await findDocument(request, context, Permission.VIEW_DOCUMENTS);
  if (result instanceof Response) return result;
  const { document, repository, session, scoped } = result;

  const versions = (await repository.listDocumentVersions(document.id, session.organizationId))
    .filter(version => isDocumentAttachmentInScope(version.attachmentType, version.attachmentId, scoped))
    .map(({ versionNumber, fileName, fileSize, uploadedAtIso }) => ({
      versionNumber, fileName, fileSize, uploadedAtIso
    }));
  return jsonResponse(200, { success: true, data: { versions } });
}

export async function PATCH(request: Request, context: Context): Promise<Response> {
  const result = await findDocument(request, context, Permission.UPLOAD_DOCUMENTS);
  if (result instanceof Response) return result;
  const { document, repository, session, scoped } = result;

  const parsed = changeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return jsonResponse(400, { success: false, code: "VALIDATION_ERROR", error: "Vérifiez les informations du document." });
  }
  const change = parsed.data;
  if (change.action === "edit" && !isDocumentAttachmentInScope(change.metadata.attachmentType, change.metadata.attachmentId, scoped)) {
    return notFound();
  }
  if (change.action === "version") {
    if (document.archivedAtIso) return conflict();
    if (!isWorkspaceDocumentKey(change.file.fileUrl, session.organizationId, document.id)) {
      return jsonResponse(400, { success: false, code: "VALIDATION_ERROR", error: "La version doit être téléversée dans le document." });
    }
    const versions = await repository.listDocumentVersions(document.id, session.organizationId);
    if (change.file.fileUrl === document.fileUrl || versions.some(version => version.fileUrl === change.file.fileUrl)) return conflict();
  }

  const updated = await repository.updateDocument(document, change);
  if (!updated) return conflict();
  await logOperatorAuditEvent({
    session,
    actionKey: `operations.document.${change.action}`,
    entityType: "document",
    entityId: document.id,
    metadata: { versionNumber: updated.versionNumber, attachmentType: updated.attachmentType, attachmentId: updated.attachmentId }
  });
  return jsonResponse(200, { success: true, data: updated });
}

export async function DELETE(request: Request, context: Context): Promise<Response> {
  const result = await findDocument(request, context, Permission.UPLOAD_DOCUMENTS);
  if (result instanceof Response) return result;
  const { document, repository, session, functions } = result;
  const archived = await deleteDocument({ documentId: document.id, session }, { repository, teamFunctionsRepository: functions });
  return jsonResponse(archived.status, archived.body);
}
