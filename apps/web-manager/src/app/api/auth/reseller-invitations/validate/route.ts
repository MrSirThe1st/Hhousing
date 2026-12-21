import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";
import { validateResellerCustomerInvitation } from "../../../../../api/reseller/reseller-invitations";
import { getRequestBrandResolution } from "../../../../../lib/brand/resolve-request-brand";
import { requestBrandIdForAuthorization } from "../../../../../lib/brand/request-brand-filter";
import { jsonResponse } from "../../../shared";

export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const brandResolution = await getRequestBrandResolution();
  const requestBrandId = requestBrandIdForAuthorization(brandResolution);

  const result = await validateResellerCustomerInvitation(searchParams.get("token"), {
    brandResellerRepository: createBrandResellerRepositoryFromEnv(process.env),
    requestBrandId
  });

  return jsonResponse(result.status, result.body);
}