import { resendReceipt } from "../../../../../../api/receipts/receipt";
import { rejectIfApiPathModuleNotEntitled } from "../../../../../../api/entitlements/require-module-entitlement";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../../../../api/shared";
import { extractAuthSessionFromCookies } from "../../../../../../auth/session-adapter";
import { createPaidInvoiceNotificationDepsFromEnv } from "../../../../../../lib/notifications/payment-confirmation-notifiers";
import {
  createInvoiceRepo,
  createPaymentRepo,
  createRepositoryFromEnv,
  createTeamFunctionsRepo,
  createTenantLeaseRepo,
  jsonResponse
} from "../../../../shared";

export async function POST(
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

  const organizationRepositoryResult = createRepositoryFromEnv();
  const paidInvoiceNotificationDeps = createPaidInvoiceNotificationDepsFromEnv();
  const result = await resendReceipt(access.data, kind, id, {
    paymentRepository: createPaymentRepo(),
    invoiceRepository: createInvoiceRepo(),
    leaseRepository: createTenantLeaseRepo(),
    organizationRepository: organizationRepositoryResult.success
      ? organizationRepositoryResult.data
      : undefined,
    teamFunctionsRepository: createTeamFunctionsRepo(),
    notifyPaidInvoice: paidInvoiceNotificationDeps.notifyPaidInvoice
  });

  return jsonResponse(result.status, result.body);
}
