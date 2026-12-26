import { getReceipt } from "../../../../../../api/receipts/receipt";
import { rejectIfApiPathModuleNotEntitled } from "../../../../../../api/entitlements/require-module-entitlement";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../../../../api/shared";
import { extractAuthSessionFromCookies } from "../../../../../../auth/session-adapter";
import { buildReceiptPdf } from "../../../../../../lib/receipts/receipt-pdf";
import {
  createInvoiceRepo,
  createPaymentRepo,
  createRepositoryFromEnv,
  createTeamFunctionsRepo,
  createTenantLeaseRepo,
  jsonResponse
} from "../../../../shared";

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
  if (!result.body.success) {
    return jsonResponse(result.status, result.body);
  }

  const repositoryResult = createRepositoryFromEnv();
  const organization = repositoryResult.success
    ? await repositoryResult.data.getOrganizationById(access.data.organizationId)
    : null;
  const pdf = buildReceiptPdf(result.body.data, organization?.name ?? "Organisation");

  return new Response(new Uint8Array(pdf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${result.body.data.reference}.pdf"`,
      "Cache-Control": "private, no-store"
    }
  });
}
