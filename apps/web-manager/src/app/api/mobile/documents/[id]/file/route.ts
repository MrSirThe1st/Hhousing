import { extractTenantSessionFromRequest } from "../../../../../../auth/session-adapter";
import { mapErrorCodeToHttpStatus } from "../../../../../../api/shared";
import {
  createSignedStorageUrl,
  DOCUMENTS_BUCKET,
  extractStorageObjectPath
} from "../../../../../../lib/storage/documents-storage";
import { createDocumentRepo, createTenantLeaseRepo, jsonResponse } from "../../../../shared";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  const params = await context.params;
  const access = await extractTenantSessionFromRequest(request);
  if (!access.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(access.code), access);
  }

  const leaseRepo = createTenantLeaseRepo();
  const documentRepo = createDocumentRepo();

  try {
    const lease = await leaseRepo.getCurrentLeaseByTenantAuthUserId(
      access.data.userId,
      access.data.organizationId
    );

    if (!lease) {
      return jsonResponse(404, {
        success: false,
        code: "NOT_FOUND",
        error: "Document not found"
      });
    }

    const document = await documentRepo.getDocumentById(params.id, access.data.organizationId);
    if (!document) {
      return jsonResponse(404, {
        success: false,
        code: "NOT_FOUND",
        error: "Document not found"
      });
    }

    const allowedAttachment =
      (document.attachmentType === "lease" && document.attachmentId === lease.id) ||
      (document.attachmentType === "tenant" && document.attachmentId === lease.tenantId);

    if (!allowedAttachment) {
      return jsonResponse(404, {
        success: false,
        code: "NOT_FOUND",
        error: "Document not found"
      });
    }

    const objectPath = extractStorageObjectPath(document.fileUrl, DOCUMENTS_BUCKET);
    if (!objectPath) {
      return jsonResponse(422, {
        success: false,
        code: "VALIDATION_ERROR",
        error: "Document storage path could not be resolved"
      });
    }

    const signedUrl = await createSignedStorageUrl({
      bucket: DOCUMENTS_BUCKET,
      objectPath,
      expiresInSeconds: 60
    });

    return Response.redirect(signedUrl, 302);
  } catch (error) {
    console.error("Failed to sign tenant document", error);
    return jsonResponse(502, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to open document"
    });
  }
}
