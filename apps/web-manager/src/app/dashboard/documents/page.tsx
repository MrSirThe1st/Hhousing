import { Permission } from "@hhousing/api-contracts";
import { listDocuments, listTenants } from "../../../api";
import { requirePermission } from "../../../api/organizations/permissions";
import DocumentLibraryPanel from "../../../components/document-library-panel";
import type { DocumentAssociation } from "../../../components/document-workspace-types";
import ReadOnlyBanner from "../../../components/read-only-banner";
import { requireDashboardSectionAccess } from "../../../lib/dashboard-access";
import { filterDocumentsByScope, filterTenantsByScope, getScopedPortfolioData } from "../../../lib/operator-scope-portfolio";
import { createDocumentRepo, createRepositoryFromEnv, createTeamFunctionsRepo, createTenantLeaseRepo } from "../../api/shared";

export default async function DocumentsPage() {
  const { session, access } = await requireDashboardSectionAccess("services");
  const functions = createTeamFunctionsRepo();
  const propertiesRepository = createRepositoryFromEnv();
  const [scoped, documentsResult, tenantsResult, owners, writeAccess, sendAccess] = await Promise.all([
    getScopedPortfolioData(session),
    listDocuments({
      session, organizationId: session.organizationId, attachmentType: null, attachmentId: null,
      documentType: null, includeArchived: true
    }, { repository: createDocumentRepo(), teamFunctionsRepository: functions }),
    listTenants({ session, organizationId: session.organizationId }, {
      repository: createTenantLeaseRepo(), teamFunctionsRepository: functions
    }),
    propertiesRepository.success ? propertiesRepository.data.listOwners(session.organizationId) : [],
    requirePermission(session, Permission.UPLOAD_DOCUMENTS, functions, true),
    requirePermission(session, Permission.MESSAGE_TENANTS, functions, true)
  ]);

  const tenants = tenantsResult.body.success ? filterTenantsByScope(tenantsResult.body.data.tenants, scoped) : [];
  const unitLabels = new Map<string, string>();
  const associations: DocumentAssociation[] = [];
  for (const { property, units } of scoped.properties) {
    associations.push({ type: "property", id: property.id, label: property.name, description: property.city });
    for (const unit of units) {
      unitLabels.set(unit.id, `${property.name} · ${unit.unitNumber}`);
      associations.push({ type: "unit", id: unit.id, label: unit.unitNumber, description: property.name });
    }
  }
  for (const tenant of tenants) {
    associations.push({ type: "tenant", id: tenant.id, label: tenant.fullName, description: tenant.email ?? undefined });
  }
  for (const lease of scoped.leases) {
    associations.push({ type: "lease", id: lease.id, label: lease.tenantFullName, description: unitLabels.get(lease.unitId) });
  }
  for (const owner of owners.filter(owner => scoped.ownerIds.has(owner.id))) {
    associations.push({ type: "owner", id: owner.id, label: owner.name });
  }

  const writable = access.servicesWritable && documentsResult.body.success && writeAccess.success;
  return <>
    {!writable && <ReadOnlyBanner />}
    <DocumentLibraryPanel
      organizationId={session.organizationId} associations={associations} writable={writable}
      canSend={documentsResult.body.success && sendAccess.success}
      unavailable={!documentsResult.body.success}
      documents={documentsResult.body.success ? filterDocumentsByScope(documentsResult.body.data.documents, scoped) : []}
      recipients={tenants.map(tenant => ({ id: tenant.id, label: tenant.fullName, description: tenant.email ?? undefined }))}
    />
  </>;
}
