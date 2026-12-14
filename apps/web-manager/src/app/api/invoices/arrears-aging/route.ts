import { getArrearsAging } from "../../../../api/invoices/arrears-aging";
import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import {
  createInvoiceRepo,
  createTeamFunctionsRepo,
  jsonResponse
} from "../../shared";

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const result = await getArrearsAging(
    {
      organizationId: url.searchParams.get("organizationId"),
      asOfDate: url.searchParams.get("asOfDate"),
      session: await extractAuthSessionFromCookies()
    },
    {
      repository: createInvoiceRepo(),
      teamFunctionsRepository: createTeamFunctionsRepo()
    }
  );

  return jsonResponse(result.status, result.body);
}
