import { deleteDocument } from "../../../../api";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../../api/shared";
import { rejectIfApiPathModuleNotEntitled } from "../../../../api/entitlements/require-module-entitlement";
import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import { getScopedPortfolioData, isDocumentAttachmentInScope } from "../../../../lib/operator-scope-portfolio";
import { createDocumentRepo, createTeamFunctionsRepo, jsonResponse } from "../../shared";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  const params = await context.params;
  const access = requireOperatorSession(await extractAuthSessionFromCookies());
  if (!access.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(access.code), access);
  }
  const session = access.data;
  const entitlementDenied = await rejectIfApiPathModuleNotEntitled(
    session.organizationId,
    new URL(_request.url).pathname
  );
  if (entitlementDenied) {
    return jsonResponse(mapErrorCodeToHttpStatus(entitlementDenied.code), entitlementDenied);
  }
  const repository = createDocumentRepo();

  const document = await repository.getDocumentById(params.id, session.organizationId);
  if (!document) {
    return jsonResponse(404, {
      success: false,
      code: "NOT_FOUND",
      error: "Document not found"
    });
  }

  const scopedPortfolio = await getScopedPortfolioData(session);
  if (!isDocumentAttachmentInScope(document.attachmentType, document.attachmentId, scopedPortfolio)) {
    return jsonResponse(404, {
      success: false,
      code: "NOT_FOUND",
      error: "Document not found"
    });
  }

  const result = await deleteDocument(
    {
      documentId: params.id,
      session
    },
    {
      repository,
      teamFunctionsRepository: createTeamFunctionsRepo()
    }
  );

  return jsonResponse(result.status, result.body);
}
