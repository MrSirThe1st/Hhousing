import { getReceipt } from "../../../../../../api/receipts/receipt";
import { rejectIfApiPathModuleNotEntitled } from "../../../../../../api/entitlements/require-module-entitlement";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../../../../api/shared";
import { extractAuthSessionFromCookies } from "../../../../../../auth/session-adapter";
import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";
import { buildReceiptHtml } from "../../../../../../lib/receipts/receipt-document";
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
  let brandPrimaryColor: string | null = null;
  if (organization?.brandId) {
    try {
      const brand = await createBrandResellerRepositoryFromEnv(process.env).getBrandById(organization.brandId);
      brandPrimaryColor = brand?.primaryColor ?? null;
    } catch {
      brandPrimaryColor = null;
    }
  }

  return new Response(
    buildReceiptHtml({
      receipt: result.body.data,
      organization,
      brandPrimaryColor
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "private, no-store"
      }
    }
  );
}
