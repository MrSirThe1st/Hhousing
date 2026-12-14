import { issueInvoice, listInvoices } from "../../../api";
import { rejectIfApiPathModuleNotEntitled } from "../../../api/entitlements/require-module-entitlement";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../api/shared";
import { extractAuthSessionFromCookies } from "../../../auth/session-adapter";
import {
  createInvoiceRepo,
  createTeamFunctionsRepo,
  createTenantLeaseRepo,
  jsonResponse
} from "../shared";

export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const access = requireOperatorSession(await extractAuthSessionFromCookies());
  if (!access.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(access.code), access);
  }
  const entitlementDenied = await rejectIfApiPathModuleNotEntitled(
    access.data.organizationId,
    new URL(request.url).pathname
  );
  if (entitlementDenied) {
    return jsonResponse(mapErrorCodeToHttpStatus(entitlementDenied.code), entitlementDenied);
  }

  const result = await listInvoices(
    {
      organizationId: searchParams.get("organizationId"),
      leaseId: searchParams.get("leaseId"),
      status: searchParams.get("status"),
      emailStatus: searchParams.get("emailStatus"),
      year: searchParams.get("year"),
      session: access.data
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
  const access = requireOperatorSession(await extractAuthSessionFromCookies());
  if (!access.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(access.code), access);
  }
  const entitlementDenied = await rejectIfApiPathModuleNotEntitled(
    access.data.organizationId,
    new URL(request.url).pathname
  );
  if (entitlementDenied) {
    return jsonResponse(mapErrorCodeToHttpStatus(entitlementDenied.code), entitlementDenied);
  }

  const body = await request.json().catch(() => null);

  const result = await issueInvoice(
    { body, session: access.data },
    {
      repository: createInvoiceRepo(),
      leaseRepository: createTenantLeaseRepo(),
      teamFunctionsRepository: createTeamFunctionsRepo(),
      createLedgerPublicId: () => `fle_${crypto.randomUUID().replace(/-/g, "")}`
    }
  );

  return jsonResponse(result.status, result.body);
}
