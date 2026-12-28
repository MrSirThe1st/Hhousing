import { acceptTenantInvitation } from "../../../../../api";
import { createAuthRepo, createId, createTenantLeaseRepo, jsonResponse, parseJsonBody } from "../../../shared";
import { invitationOrganizationAvailable } from "../organization-access";

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await parseJsonBody(request);
  } catch {
    return jsonResponse(400, {
      success: false,
      code: "VALIDATION_ERROR",
      error: "Body must be valid JSON"
    });
  }

  try {
    const result = await acceptTenantInvitation(
      {
        body
      },
      {
        repository: createTenantLeaseRepo(),
        authRepository: createAuthRepo(),
        createMembershipId: () => createId("mem"),
        supabaseAdminUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
        supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
        assertOrganizationAvailable: (id) => invitationOrganizationAvailable(request, id)
      }
    );

    return jsonResponse(result.status, result.body);
  } catch (error) {
    const reason = error instanceof Error && ["AUTH_LOOKUP_FAILED", "AUTH_CREATION_FAILED"].includes(error.message)
      ? error.message
      : "ACTIVATION_FAILED";
    console.error("[tenant-invitation]", reason);
    return jsonResponse(503, {
      success: false,
      code: "SERVICE_UNAVAILABLE",
      error: "Activation temporairement indisponible. Réessayez dans quelques minutes."
    });
  }
}
