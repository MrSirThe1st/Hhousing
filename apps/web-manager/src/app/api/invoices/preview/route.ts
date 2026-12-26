import { Permission, parseIssueInvoiceInput } from "@hhousing/api-contracts";
import { rejectIfApiPathModuleNotEntitled } from "../../../../api/entitlements/require-module-entitlement";
import { loadPeriodInvoiceDraft } from "../../../../api/invoices/invoice";
import { requirePermission } from "../../../../api/organizations/permissions";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../../api/shared";
import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import { getScopedPortfolioData } from "../../../../lib/operator-scope-portfolio";
import { createTeamFunctionsRepo, createTenantLeaseRepo, jsonResponse } from "../../shared";

export async function GET(request: Request): Promise<Response> {
  const access = requireOperatorSession(await extractAuthSessionFromCookies());
  if (!access.success) return jsonResponse(mapErrorCodeToHttpStatus(access.code), access);

  const { pathname, searchParams } = new URL(request.url);
  const entitlement = await rejectIfApiPathModuleNotEntitled(access.data.organizationId, pathname);
  if (entitlement) return jsonResponse(mapErrorCodeToHttpStatus(entitlement.code), entitlement);
  const permission = await requirePermission(access.data, Permission.RECORD_PAYMENT, createTeamFunctionsRepo(), true);
  if (!permission.success) return jsonResponse(403, permission);

  const input = parseIssueInvoiceInput({
    organizationId: access.data.organizationId,
    leaseId: searchParams.get("leaseId"),
    period: searchParams.get("period")
  }, access.data.organizationId);
  if (!input.success) return jsonResponse(mapErrorCodeToHttpStatus(input.code), input);

  const { leases } = await getScopedPortfolioData(access.data);
  const lease = leases.find(({ id }) => id === input.data.leaseId);
  if (!lease) return jsonResponse(404, { success: false, code: "NOT_FOUND", error: "Contrat de bail introuvable." });

  const draft = await loadPeriodInvoiceDraft(lease, input.data.period, createTenantLeaseRepo());
  if (!draft.success) return jsonResponse(400, draft);
  const { totalAmount, currencyCode, dueDate } = draft.data;
  return jsonResponse(200, { success: true, data: { totalAmount, currencyCode, dueDate } });
}
