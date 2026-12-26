import { listResellerActivity } from "../../../../api/reseller/reseller-console";
import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import { jsonResponse } from "../../shared";
import { createResellerRouteDeps } from "../shared";

export async function GET(request: Request): Promise<Response> {
  try {
    const session = await extractAuthSessionFromCookies();
    const deps = await createResellerRouteDeps();
    const url = new URL(request.url);
    const result = await listResellerActivity(session, deps, {
      actionKey: url.searchParams.get("actionKey"),
      limit: Number(url.searchParams.get("limit") ?? "50")
    });
    return jsonResponse(result.status, result.body);
  } catch (error) {
    console.error("GET /api/reseller/activity failed", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to load activity"
    });
  }
}
