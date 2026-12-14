import type { ApiResult, AuthSession } from "@hhousing/api-contracts";
import { Permission } from "@hhousing/api-contracts";
import type { DocumentRepository } from "@hhousing/data-access";
import { requirePermission, type TeamPermissionRepository } from "../organizations/permissions";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../shared";
import {
  assertObjectPathInOrganization,
  createSignedStorageUrl,
  DOCUMENTS_BUCKET,
  extractStorageObjectPath
} from "../../lib/storage/documents-storage";
import type { ScopedPortfolioData } from "../../lib/operator-scope-portfolio";
import { isDocumentAttachmentInScope } from "../../lib/operator-scope-portfolio";

export interface ResolveDocumentFileRequest {
  documentId: string;
  session: AuthSession | null;
  scopedPortfolio: ScopedPortfolioData;
  expiresInSeconds?: number;
}

export interface ResolveDocumentFileDeps {
  repository: DocumentRepository;
  teamFunctionsRepository: TeamPermissionRepository;
  createSignedUrl?: typeof createSignedStorageUrl;
}

export type ResolveDocumentFileResult =
  | { status: number; body: ApiResult<{ signedUrl: string; fileName: string; mimeType: string }> }
  | { status: number; redirectUrl: string; fileName: string };

export async function resolveOperatorDocumentFile(
  request: ResolveDocumentFileRequest,
  deps: ResolveDocumentFileDeps
): Promise<ResolveDocumentFileResult> {
  const sessionResult = requireOperatorSession(request.session);
  if (!sessionResult.success) {
    return { status: mapErrorCodeToHttpStatus(sessionResult.code), body: sessionResult };
  }

  const permissionResult = await requirePermission(
    sessionResult.data,
    Permission.VIEW_DOCUMENTS,
    deps.teamFunctionsRepository
  );
  if (!permissionResult.success) {
    return { status: mapErrorCodeToHttpStatus(permissionResult.code), body: permissionResult };
  }

  const organizationId = sessionResult.data.organizationId ?? "";
  const document = await deps.repository.getDocumentById(request.documentId, organizationId);
  if (!document) {
    return {
      status: 404,
      body: { success: false, code: "NOT_FOUND", error: "Document not found" }
    };
  }

  if (!isDocumentAttachmentInScope(document.attachmentType, document.attachmentId, request.scopedPortfolio)) {
    return {
      status: 404,
      body: { success: false, code: "NOT_FOUND", error: "Document not found" }
    };
  }

  const objectPath = extractStorageObjectPath(document.fileUrl, DOCUMENTS_BUCKET);
  if (!objectPath) {
    return {
      status: 422,
      body: {
        success: false,
        code: "VALIDATION_ERROR",
        error: "Document storage path could not be resolved"
      }
    };
  }

  if (!assertObjectPathInOrganization(objectPath, organizationId)) {
    return {
      status: 404,
      body: { success: false, code: "NOT_FOUND", error: "Document not found" }
    };
  }

  try {
    const createSignedUrl = deps.createSignedUrl ?? createSignedStorageUrl;
    const signedUrl = await createSignedUrl({
      bucket: DOCUMENTS_BUCKET,
      objectPath,
      expiresInSeconds: request.expiresInSeconds ?? 60
    });

    return {
      status: 302,
      redirectUrl: signedUrl,
      fileName: document.fileName
    };
  } catch (error) {
    return {
      status: 502,
      body: {
        success: false,
        code: "INTERNAL_ERROR",
        error: error instanceof Error ? error.message : "Failed to sign document URL"
      }
    };
  }
}
