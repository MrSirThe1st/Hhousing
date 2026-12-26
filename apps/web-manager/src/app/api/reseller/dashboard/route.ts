import { getResellerDashboard } from "../../../../api/reseller/reseller-console";
import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import { jsonResponse } from "../../shared";
import { createResellerRouteDeps } from "../shared";

export async function GET(): Promise<Response> {
  try {
    const session = await extractAuthSessionFromCookies();
    const deps = await createResellerRouteDeps();
    const result = await getResellerDashboard(session, deps);
    return jsonResponse(result.status, result.body);
  } catch (error) {
    console.error("GET /api/reseller/dashboard failed", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to load dashboard"
    });
  }
}
