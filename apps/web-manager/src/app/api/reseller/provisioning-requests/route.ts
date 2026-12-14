import {
  createResellerProvisioningRequest,
  listResellerProvisioningRequests
} from "../../../../api/reseller/reseller-admin";
import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import { jsonResponse, parseJsonBody } from "../../shared";
import { createResellerRouteDeps } from "../shared";

export async function GET(): Promise<Response> {
  try {
    const session = await extractAuthSessionFromCookies();
    const deps = await createResellerRouteDeps();
    const result = await listResellerProvisioningRequests(session, deps);
    return jsonResponse(result.status, result.body);
  } catch (error) {
    console.error("GET /api/reseller/provisioning-requests failed", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to list provisioning requests"
    });
  }
}

export async function POST(request: Request): Promise<Response> {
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

  try {
    const session = await extractAuthSessionFromCookies();
    const deps = await createResellerRouteDeps();
    const result = await createResellerProvisioningRequest(session, body, deps);
    return jsonResponse(result.status, result.body);
  } catch (error) {
    console.error("POST /api/reseller/provisioning-requests failed", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to create provisioning request"
    });
  }
}
