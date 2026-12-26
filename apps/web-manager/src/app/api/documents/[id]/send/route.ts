import { Permission } from "@hhousing/api-contracts";
import { z } from "zod";
import { logOperatorAuditEvent } from "../../../../../api/audit-log";
import { rejectIfApiPathModuleNotEntitled } from "../../../../../api/entitlements/require-module-entitlement";
import { requirePermission } from "../../../../../api/organizations/permissions";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../../../api/shared";
import { isDeliverableTenantEmail } from "../../../../../api/tenants/tenant-password-reset";
import { extractAuthSessionFromCookies } from "../../../../../auth/session-adapter";
import { documentTitle } from "../../../../../lib/document-workspace";
import { getDefaultNotificationChannels } from "../../../../../lib/notifications/channels";
import { sendDocumentCommunication } from "../../../../../lib/notifications/document-communication";
import { getScopedPortfolioData, isDocumentAttachmentInScope } from "../../../../../lib/operator-scope-portfolio";
import { assertObjectPathInOrganization, createSignedStorageUrl, extractStorageObjectPath } from "../../../../../lib/storage/documents-storage";
import { communicationPhone } from "../../../../../lib/whatsapp/tenant-consent";
import { createDocumentRepo, createId, createRepositoryFromEnv, createTeamFunctionsRepo, createTenantLeaseRepo, jsonResponse } from "../../../shared";

const recipientSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("tenant"), tenantId: z.string().min(1).max(128) }).strict(),
  z.object({ kind: z.literal("email"), email: z.email().trim() }).strict()
]);

export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  const access = requireOperatorSession(await extractAuthSessionFromCookies());
  if (!access.success) return jsonResponse(mapErrorCodeToHttpStatus(access.code), access);
  const session = access.data;
  const { organizationId } = session;

  const entitlement = await rejectIfApiPathModuleNotEntitled(organizationId, new URL(request.url).pathname);
  if (entitlement) return jsonResponse(mapErrorCodeToHttpStatus(entitlement.code), entitlement);
  const functions = createTeamFunctionsRepo();
  for (const permission of [Permission.VIEW_DOCUMENTS, Permission.MESSAGE_TENANTS]) {
    const allowed = await requirePermission(session, permission, functions, true);
    if (!allowed.success) return jsonResponse(mapErrorCodeToHttpStatus(allowed.code), allowed);
  }

  const parsed = recipientSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonResponse(400, { success: false, code: "VALIDATION_ERROR", error: "Sélectionnez un destinataire valide." });

  const scoped = await getScopedPortfolioData(session);
  const { id } = await context.params;
  const document = await createDocumentRepo().getDocumentById(id, organizationId);
  if (!document || document.organizationId !== organizationId
      || !isDocumentAttachmentInScope(document.attachmentType, document.attachmentId, scoped)) {
    return jsonResponse(404, { success: false, code: "NOT_FOUND", error: "Document introuvable." });
  }
  if (document.archivedAtIso) return jsonResponse(409, { success: false, code: "CONFLICT", error: "Restaurez le document avant de l’envoyer." });

  const tenant = parsed.data.kind === "tenant" && scoped.tenantIds.has(parsed.data.tenantId)
    ? await createTenantLeaseRepo().getTenantById(parsed.data.tenantId, organizationId) : null;
  if (parsed.data.kind === "tenant" && (!tenant || tenant.organizationId !== organizationId)) {
    return jsonResponse(404, { success: false, code: "NOT_FOUND", error: "Locataire introuvable." });
  }
  const email = parsed.data.kind === "email" ? parsed.data.email : tenant?.email?.trim() ?? "";
  const configured = getDefaultNotificationChannels();
  const canEmail = configured.includes("email") && isDeliverableTenantEmail(email)
    && z.email().safeParse(email).success && Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL);
  const phone = tenant && configured.includes("whatsapp") ? await communicationPhone(session, tenant) : null;

  let path: string | null;
  try { path = extractStorageObjectPath(document.fileUrl); } catch { path = null; }
  if (!path || !assertObjectPathInOrganization(path, organizationId)) {
    return jsonResponse(404, { success: false, code: "NOT_FOUND", error: "Fichier introuvable." });
  }

  const organizationRepository = createRepositoryFromEnv();
  const organization = organizationRepository.success
    ? await organizationRepository.data.getOrganizationById(organizationId) : null;
  const documentsLink = phone ? await createSignedStorageUrl({ objectPath: path, expiresInSeconds: 86400 }).catch(() => "") : "";
  const title = documentTitle(document);
  const channels = configured.filter(channel => channel === "email" ? canEmail : Boolean(phone));
  const results = channels.length ? await sendDocumentCommunication({
    channels, organizationId, tenantId: tenant?.id ?? null, tenantEmail: email,
    tenantPhone: phone, tenantWhatsappNumber: phone, tenantWhatsappOptIn: tenant?.whatsappOptIn ?? false,
    tenantFullName: tenant?.fullName ?? "Destinataire", organizationName: organization?.name ?? "Haraka Property",
    propertyLabel: title, documentsLink, emailSubject: `Document partagé · ${title.replace(/[\r\n]/g, " ")}`,
    emailBody: "Bonjour,\nVotre gestionnaire vous transmet le document en pièce jointe.",
    organization, attachments: [{ fileName: document.fileName, mimeType: document.mimeType, fileUrl: path }],
    createMessageId: () => createId("wam")
  }) : [];
  const notifications = configured.map(channel => ({
    channel, status: channel === "whatsapp" && phone && !documentsLink ? "failed" as const
      : results.find(result => result.channel === channel)?.status ?? "skipped" as const
  }));
  await logOperatorAuditEvent({ session, actionKey: "operations.document.send", entityType: "document", entityId: id,
    metadata: { tenantId: tenant?.id ?? null, notifications } });
  return jsonResponse(200, { success: true, data: { notifications } });
}
