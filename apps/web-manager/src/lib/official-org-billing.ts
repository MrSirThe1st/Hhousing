import { createOrganizationPropertyUnitRepositoryFromEnv } from "@hhousing/data-access";
import { isOfficialOrganizationKind } from "@hhousing/domain";

export async function isOfficialOrganizationBillingExcluded(
  organizationId: string
): Promise<boolean> {
  const repositoryResult = createOrganizationPropertyUnitRepositoryFromEnv(process.env);
  if (!repositoryResult.success) {
    return true;
  }
  try {
    const organization = await repositoryResult.data.getOrganizationById(organizationId);
    if (!organization) {
      return true;
    }
    return isOfficialOrganizationKind(organization.orgKind);
  } catch {
    return true;
  }
}
