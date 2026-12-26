import { Permission } from "@hhousing/api-contracts";
import { requirePermission } from "../../../api/organizations/permissions";
import { communicateLease } from "@/lib/notifications/move-in";
import { z } from "zod";
import { createDocument, listDocuments } from "../../../api";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../api/shared";
import { rejectIfApiPathModuleNotEntitled } from "../../../api/entitlements/require-module-entitlement";
import { extractAuthSessionFromCookies } from "../../../auth/session-adapter";
import {
  filterDocumentsByScope,
  documentMatchesContext,
  getScopedPortfolioData,
  isDocumentAttachmentInScope
} from "../../../lib/operator-scope-portfolio";
import {
  captureServerEvent,
  readPostHogDistinctId
} from "../../../lib/posthog-server";
import { createId, createDocumentRepo, createTeamFunctionsRepo, jsonResponse, parseJsonBody } from "../shared";

export async function POST(request: Request): Promise<Response> {
  const access = requireOperatorSession(await extractAuthSessionFromCookies());
  if (!access.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(access.code), access);
  }
  const session = access.data;
  const entitlementDenied = await rejectIfApiPathModuleNotEntitled(
    session.organizationId,
    new URL(request.url).pathname
  );
  if (entitlementDenied) {
    return jsonResponse(mapErrorCodeToHttpStatus(entitlementDenied.code), entitlementDenied);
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

  if (typeof body === "object" && body !== null) {
    const payload = body as Record<string, unknown>;
    const attachmentType = payload.attachmentType;
    const attachmentId = typeof payload.attachmentId === "string" ? payload.attachmentId : null;

    if (
      attachmentId !== null &&
      (attachmentType === "property" || attachmentType === "unit" || attachmentType === "tenant" || attachmentType === "lease" || attachmentType === "owner")
    ) {
      const scopedPortfolio = await getScopedPortfolioData(session);
      if (!isDocumentAttachmentInScope(attachmentType, attachmentId, scopedPortfolio)) {
        return jsonResponse(404, {
          success: false,
          code: "NOT_FOUND",
          error: "Attachment not found"
        });
      }
    }
  }

  const signedCopy = z.object({
    attachmentType: z.literal("lease"), documentType: z.literal("lease_agreement"), signedCopy: z.literal(true)
  }).safeParse(body).success;
  if (signedCopy) {
    const allowed = await requirePermission(session, Permission.MESSAGE_TENANTS, createTeamFunctionsRepo());
    if (!allowed.success) return jsonResponse(mapErrorCodeToHttpStatus(allowed.code), allowed);
  }

  const result = await createDocument(
    {
      body,
      session
    },
    {
      repository: createDocumentRepo(),
      teamFunctionsRepository: createTeamFunctionsRepo(),
      createId: () => createId("doc")
    }
  );

  if (result.body.success) {
    const doc = result.body.data;
    if (signedCopy && doc.attachmentType === "lease" && doc.attachmentId && doc.documentType === "lease_agreement") {
      const notifications = await communicateLease(session, doc.attachmentId, { signedDocumentId: doc.id });
      Object.assign(doc, { notifications });
    }
    const attachmentType =
      typeof body === "object" && body !== null && typeof (body as { attachmentType?: unknown }).attachmentType === "string"
        ? (body as { attachmentType: string }).attachmentType
        : undefined;
    const documentType =
      typeof body === "object" && body !== null && typeof (body as { documentType?: unknown }).documentType === "string"
        ? (body as { documentType: string }).documentType
        : undefined;

    await captureServerEvent({
      distinctId: readPostHogDistinctId(request, session.userId),
      event: "document_uploaded",
      properties: {
        organization_id: session.organizationId,
        attachment_type: attachmentType,
        document_type: documentType,
        source: "api"
      }
    });
  }

  return jsonResponse(result.status, result.body);
}

export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const access = requireOperatorSession(await extractAuthSessionFromCookies());
  if (!access.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(access.code), access);
  }
  const session = access.data;
  const entitlementDenied = await rejectIfApiPathModuleNotEntitled(
    session.organizationId,
    new URL(request.url).pathname
  );
  if (entitlementDenied) {
    return jsonResponse(mapErrorCodeToHttpStatus(entitlementDenied.code), entitlementDenied);
  }

  const attachmentType = searchParams.get("attachmentType");
  const attachmentId = searchParams.get("attachmentId");
  const inherited = Boolean(attachmentId && ["property", "tenant", "unit"].some(type => type === attachmentType));
  const result = await listDocuments(
    {
      organizationId: searchParams.get("organizationId"),
      attachmentType: inherited ? null : attachmentType,
      attachmentId: inherited ? null : attachmentId,
      documentType: searchParams.get("documentType"),
      session
    },
    {
      repository: createDocumentRepo(),
      teamFunctionsRepository: createTeamFunctionsRepo()
    }
  );

  if (result.body.success && session !== null) {
    const scopedPortfolio = await getScopedPortfolioData(session);
    return jsonResponse(result.status, {
      success: true,
      data: {
        documents: filterDocumentsByScope(result.body.data.documents, scopedPortfolio)
          .filter(document => !inherited || documentMatchesContext(
            document, attachmentType as "property" | "tenant" | "unit", attachmentId!, scopedPortfolio
          ))
      }
    });
  }

  return jsonResponse(result.status, result.body);
}
