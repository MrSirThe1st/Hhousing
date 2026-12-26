import { validateResellerAdminInvitation } from "../../../../../api/reseller/reseller-console";
import { jsonResponse } from "../../../shared";
import { getRequestBrandResolution } from "../../../../../lib/brand/resolve-request-brand";
import { requestBrandIdForAuthorization } from "../../../../../lib/brand/request-brand-filter";
import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";

export async function GET(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const brandResolution = await getRequestBrandResolution();
    const result = await validateResellerAdminInvitation(url.searchParams.get("token"), {
      brandResellerRepository: createBrandResellerRepositoryFromEnv(process.env),
      requestBrandId: requestBrandIdForAuthorization(brandResolution)
    });
    return jsonResponse(result.status, result.body);
  } catch (error) {
    console.error("GET /api/auth/reseller-admin-invitations/validate failed", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to validate invitation"
    });
  }
}
