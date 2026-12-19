import { getOwnerPortalSession } from "@/lib/owner-portal/server-session";
import { loadOwnerFinancialReport } from "@/lib/owner-portal/load-owner-financial-report";
import { buildOwnerStatementCsv } from "@/lib/owner-portal/owner-reporting";
import { jsonResponse } from "@/app/api/shared";
import { rejectIfV1FeatureDeferred } from "@/lib/v1-deferred-feature-guard";
import { normalizeFinanceFilters } from "@/lib/finance-reporting";
import { FinanceExportCapError } from "@/lib/finance-export-cap";

export async function GET(request: Request): Promise<Response> {
  const session = await getOwnerPortalSession();
  if (session === null) {
    return jsonResponse(401, {
      success: false,
      error: "Session owner introuvable"
    });
  }

  const deferred = rejectIfV1FeatureDeferred("reports");
  if (deferred !== null) {
    return jsonResponse(403, deferred);
  }

  const url = new URL(request.url);
  const filters = normalizeFinanceFilters({
    from: url.searchParams.get("from") ?? undefined,
    to: url.searchParams.get("to") ?? undefined
  });

  try {
    const report = await loadOwnerFinancialReport(session, filters.from, filters.to, {
      includeLedger: true
    });
    if (session.accesses.length > 0 && report.scopes.length === 0) {
      return jsonResponse(403, {
        success: false,
        error: "Les rapports propriétaire ne sont pas inclus dans l'offre de cette organisation"
      });
    }
    const csv = buildOwnerStatementCsv({
      from: report.from,
      to: report.to,
      reportingCurrency: report.reportingCurrency,
      statement: report.statement,
      reportingConversion: report.reportingConversion,
      revenueLedger: report.revenueLedger,
      expenseLedger: report.expenseLedger
    });

    return new Response(csv, {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="owner-statement-${filters.from}-to-${filters.to}.csv"`
      }
    });
  } catch (error) {
    if (error instanceof FinanceExportCapError) {
      return jsonResponse(400, { success: false, error: error.message });
    }
    throw error;
  }
}
