import { getReceipt } from "../../../../../api/receipts/receipt";
import { rejectIfApiPathModuleNotEntitled } from "../../../../../api/entitlements/require-module-entitlement";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../../../api/shared";
import { extractAuthSessionFromCookies } from "../../../../../auth/session-adapter";
import {
  createInvoiceRepo,
  createPaymentRepo,
  createTeamFunctionsRepo,
  createTenantLeaseRepo,
  jsonResponse
} from "../../../shared";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ kind: string; id: string }> }
): Promise<Response> {
  const { kind, id } = await params;
  const access = requireOperatorSession(await extractAuthSessionFromCookies());
  if (!access.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(access.code), access);
  }
  const entitlementDenied = await rejectIfApiPathModuleNotEntitled(
    access.data.organizationId,
    "/api/receipts"
  );
  if (entitlementDenied) {
    return jsonResponse(mapErrorCodeToHttpStatus(entitlementDenied.code), entitlementDenied);
  }

  const result = await getReceipt(access.data, kind, id, {
    paymentRepository: createPaymentRepo(),
    invoiceRepository: createInvoiceRepo(),
    leaseRepository: createTenantLeaseRepo(),
    teamFunctionsRepository: createTeamFunctionsRepo()
  });

  return jsonResponse(result.status, result.body);
}
