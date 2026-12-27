import { createRepositoryFromEnv } from "../../shared";
import { resolveBrandForHostname } from "../../../../lib/brand/resolve-request-brand";
import { readHostnameFromRequest } from "../../../../lib/maintenance/read-maintenance-edge";

export async function invitationOrganizationAvailable(request: Request, organizationId: string): Promise<boolean> {
  const brand = await resolveBrandForHostname(readHostnameFromRequest(request));
  if (!brand.success) return false;

  const repo = createRepositoryFromEnv();
  if (!repo.success) return false;

  const organization = await repo.data.getOrganizationById(organizationId);
  return organization?.status === "active" && (organization.brandId || "brand_haraka") === brand.brand.id;
}
