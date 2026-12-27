import { validateTenantInvitation } from "../../../../../api";
import { createTenantLeaseRepo, jsonResponse } from "../../../shared";
import { invitationOrganizationAvailable } from "../organization-access";

export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url);

  const result = await validateTenantInvitation(
    {
      token: searchParams.get("token")
    },
    {
      repository: createTenantLeaseRepo(),
      assertOrganizationAvailable: (id) => invitationOrganizationAvailable(request, id)
    }
  );

  const response = jsonResponse(result.status, result.body);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
