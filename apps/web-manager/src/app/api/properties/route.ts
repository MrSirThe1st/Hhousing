import { createProperty } from "../../../api";
import { rejectIfApiPathModuleNotEntitled } from "../../../api/entitlements/require-module-entitlement";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../api/shared";
import { extractAuthSessionFromCookies } from "../../../auth/session-adapter";
import {
  captureServerEvent,
  captureServerException,
  readPostHogDistinctId
} from "../../../lib/posthog-server";
import { createId, createRepositoryFromEnv, createTeamFunctionsRepo, jsonResponse, parseJsonBody } from "../shared";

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

  const repositoryResult = createRepositoryFromEnv();
  if (!repositoryResult.success) {
    return jsonResponse(500, repositoryResult);
  }

  try {
    const result = await createProperty(
      {
        body,
        session
      },
      {
        repository: repositoryResult.data,
        teamFunctionsRepository: createTeamFunctionsRepo(),
        createId
      }
    );

    if (result.body.success) {
      await captureServerEvent({
        distinctId: readPostHogDistinctId(request, session.userId),
        event: "property_created",
        properties: {
          organization_id: session.organizationId,
          source: "api"
        }
      });
    }

    return jsonResponse(result.status, result.body);
  } catch (error) {
    if (error instanceof Error && error.message === "FLOOR_SCHEMA_NOT_READY") {
      return jsonResponse(503, { success: false, code: "SERVICE_UNAVAILABLE", error: "La gestion des étages nécessite la migration 0094." });
    }
    await captureServerException(error, readPostHogDistinctId(request, session.userId));
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Unexpected server error while creating property"
    });
  }
}
