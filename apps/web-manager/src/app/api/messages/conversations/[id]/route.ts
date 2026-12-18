import { getManagerConversationDetail } from "../../../../../api";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../../../api/shared";
import { rejectIfApiPathModuleNotEntitled } from "../../../../../api/entitlements/require-module-entitlement";
import { extractAuthSessionFromCookies } from "../../../../../auth/session-adapter";
import { getScopedPortfolioData } from "../../../../../lib/operator-scope-portfolio";
import { rejectIfV1FeatureDeferred } from "../../../../../lib/v1-deferred-feature-guard";
import {
  createMessageRepo,
  createTeamFunctionsRepo,
  jsonResponse
} from "../../../shared";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, { params }: RouteParams): Promise<Response> {
  const { id } = await params;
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

  const deferred = rejectIfV1FeatureDeferred("messaging");
  if (deferred !== null) {
    return jsonResponse(403, deferred);
  }

  const result = await getManagerConversationDetail(
    {
      session,
      conversationId: id
    },
    {
      repository: createMessageRepo(),
      teamFunctionsRepository: createTeamFunctionsRepo()
    }
  );

  if (result.body.success) {
    const scopedPortfolio = await getScopedPortfolioData(session);
    if (!scopedPortfolio.propertyIds.has(result.body.data.context.unit.propertyId)) {
      return jsonResponse(404, {
        success: false,
        code: "NOT_FOUND",
        error: "Conversation not found"
      });
    }
  }

  return jsonResponse(result.status, result.body);
}
