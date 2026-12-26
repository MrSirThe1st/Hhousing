import {
  getResellerReport,
  resellerReportToCsv
} from "../../../../api/reseller/reseller-console";
import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import { jsonResponse } from "../../shared";
import { createResellerRouteDeps } from "../shared";

export async function GET(request: Request): Promise<Response> {
  try {
    const session = await extractAuthSessionFromCookies();
    const deps = await createResellerRouteDeps();
    const result = await getResellerReport(session, deps);
    if (!result.body.success) {
      return jsonResponse(result.status, result.body);
    }
    const url = new URL(request.url);
    if (url.searchParams.get("format") === "csv") {
      const status = url.searchParams.get("status");
      const report = {
        ...result.body.data,
        customers: status
          ? result.body.data.customers.filter((row) => row.subscriptionStatus === status)
          : result.body.data.customers
      };
      return new Response(resellerReportToCsv(report), {
        status: 200,
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": "attachment; filename=\"rapport-commercial.csv\""
        }
      });
    }
    return jsonResponse(result.status, result.body);
  } catch (error) {
    console.error("GET /api/reseller/reports failed", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to load report"
    });
  }
}
