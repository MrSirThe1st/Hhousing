import { sendTenantMessage } from "../../../../../../../api";
import { mapErrorCodeToHttpStatus } from "../../../../../../../api/shared";
import { extractTenantSessionFromRequest } from "../../../../../../../auth/session-adapter";
import { rejectIfV1FeatureDeferred } from "../../../../../../../lib/v1-deferred-feature-guard";
import {
  createId,
  createMessageRepo,
  jsonResponse,
  parseJsonBody
} from "../../../../../shared";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, { params }: RouteParams): Promise<Response> {
  const { id } = await params;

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

  const access = await extractTenantSessionFromRequest(request);

  if (!access.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(access.code), access);
  }

  const deferred = rejectIfV1FeatureDeferred("tenantMessaging");
  if (deferred !== null) {
    return jsonResponse(403, deferred);
  }

  const result = await sendTenantMessage(
    {
      session: access.data,
      conversationId: id,
      body
    },
    {
      repository: createMessageRepo(),
      createId
    }
  );

  return jsonResponse(result.status, result.body);
}
