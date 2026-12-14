import { getArrearsAging } from "../../../../api/invoices/arrears-aging";
import { rejectIfApiPathModuleNotEntitled } from "../../../../api/entitlements/require-module-entitlement";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../../api/shared";
import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import {
  createInvoiceRepo,
  createTeamFunctionsRepo,
  jsonResponse
} from "../../shared";

export async function GET(request: Request): Promise<Response> {
  const access = requireOperatorSession(await extractAuthSessionFromCookies());
  if (!access.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(access.code), access);
  }
  const url = new URL(request.url);
  const entitlementDenied = await rejectIfApiPathModuleNotEntitled(
    access.data.organizationId,
    url.pathname
  );
  if (entitlementDenied) {
    return jsonResponse(mapErrorCodeToHttpStatus(entitlementDenied.code), entitlementDenied);
  }

  const result = await getArrearsAging(
    {
      organizationId: url.searchParams.get("organizationId"),
      asOfDate: url.searchParams.get("asOfDate"),
      session: access.data
    },
    {
      repository: createInvoiceRepo(),
      teamFunctionsRepository: createTeamFunctionsRepo()
    }
  );

  return jsonResponse(result.status, result.body);
}
