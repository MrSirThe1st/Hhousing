import { acceptTenantInvitation } from "../../../../../api";
import { createAuthRepo, createId, createRepositoryFromEnv, createTenantLeaseRepo, jsonResponse, parseJsonBody } from "../../../shared";
import { resolveBrandForHostname } from "../../../../../lib/brand/resolve-request-brand";
import { readHostnameFromRequest } from "../../../../../lib/maintenance/read-maintenance-edge";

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
      assertOrganizationAvailable: async (organizationId) => {
        const brand = await resolveBrandForHostname(readHostnameFromRequest(request));
        if (!brand.success) {
          return false;
        }
        const repo = createRepositoryFromEnv();
        if (!repo.success) {
          return false;
        }
        const organization = await repo.data.getOrganizationById(organizationId);
        if (!organization || organization.status !== "active") {
          return false;
        }
        const organizationBrandId = organization.brandId && organization.brandId !== ""
          ? organization.brandId
          : "brand_haraka";
        return organizationBrandId === brand.brand.id;
      }
    }
  );

  return jsonResponse(result.status, result.body);
}