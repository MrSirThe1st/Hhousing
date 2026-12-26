import { resolveOperatorDocumentFile } from "../../../../../api/documents/document-file";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../../../api/shared";
import { rejectIfApiPathModuleNotEntitled } from "../../../../../api/entitlements/require-module-entitlement";
import { extractAuthSessionFromCookies } from "../../../../../auth/session-adapter";
import { getScopedPortfolioData } from "../../../../../lib/operator-scope-portfolio";
import { createDocumentRepo, createTeamFunctionsRepo, jsonResponse } from "../../../shared";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  const params = await context.params;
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

  const search = new URL(_request.url).searchParams;
  const version = search.has("version") ? Number(search.get("version")) : undefined;
  if (version !== undefined && (!Number.isInteger(version) || version < 1 || version > 2147483647)) {
    return jsonResponse(400, { success: false, code: "VALIDATION_ERROR", error: "Version invalide." });
  }
  const repository = createDocumentRepo();
  const scopedPortfolio = await getScopedPortfolioData(access.data);
  const result = await resolveOperatorDocumentFile(
    {
      documentId: params.id,
      session: access.data,
      scopedPortfolio,
      version,
      download: search.get("download") === "1"
    },
    {
      repository,
      findVersion: repository.getDocumentVersion,
      teamFunctionsRepository: createTeamFunctionsRepo()
    }
  );

  if ("redirectUrl" in result) {
    return Response.redirect(result.redirectUrl, 302);
  }

  return jsonResponse(result.status, result.body);
}
