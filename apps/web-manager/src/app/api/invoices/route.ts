import { issueInvoice, listInvoices } from "../../../api";
import { extractAuthSessionFromCookies } from "../../../auth/session-adapter";
import {
  createInvoiceRepo,
  createTeamFunctionsRepo,
  createTenantLeaseRepo,
  jsonResponse
} from "../shared";

export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const session = await extractAuthSessionFromCookies();

  const result = await listInvoices(
    {
      organizationId: searchParams.get("organizationId"),
      leaseId: searchParams.get("leaseId"),
      status: searchParams.get("status"),
      emailStatus: searchParams.get("emailStatus"),
      year: searchParams.get("year"),
      session
    },
    {
      repository: createInvoiceRepo(),
      teamFunctionsRepository: createTeamFunctionsRepo()
    }
  );

  return jsonResponse(result.status, result.body);
}

/** NHO-30: issue period invoice before collect. Requires migration 0073+. */
export async function POST(request: Request): Promise<Response> {
  const session = await extractAuthSessionFromCookies();
  const body = await request.json().catch(() => null);

  const result = await issueInvoice(
    { body, session },
    {
      repository: createInvoiceRepo(),
      leaseRepository: createTenantLeaseRepo(),
      teamFunctionsRepository: createTeamFunctionsRepo(),
      createLedgerPublicId: () => `fle_${crypto.randomUUID().replace(/-/g, "")}`
    }
  );

  return jsonResponse(result.status, result.body);
}
