import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";
import { validateResellerCustomerInvitation } from "../../../../../api/reseller/reseller-invitations";
import { getRequestBrandResolution } from "../../../../../lib/brand/resolve-request-brand";
import { jsonResponse } from "../../../shared";

export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const brandResolution = await getRequestBrandResolution();
  const requestBrandId =
    brandResolution.success
      ? brandResolution.brand.id
      : brandResolution.code === "repository_unavailable"
        ? null
        : brandResolution.code === "host_not_allowed" || brandResolution.code === "brand_inactive"
          ? "__host_not_allowlisted__"
          : null;

  const result = await validateResellerCustomerInvitation(searchParams.get("token"), {
    brandResellerRepository: createBrandResellerRepositoryFromEnv(process.env),
    requestBrandId
  });

  return jsonResponse(result.status, result.body);
}