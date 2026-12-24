import { leaseHistory } from "@/lib/notifications/lease-history";
import UiIcon from "@/components/ui-icon";
import Link from "next/link";
import { Permission } from "@hhousing/api-contracts";
import { requirePermission } from "../../../../api/organizations/permissions";
import { filterDocumentsByScope, getScopedPortfolioData } from "../../../../lib/operator-scope-portfolio";
import { createDocumentRepo, createRepositoryFromEnv, createTeamFunctionsRepo, createTenantLeaseRepo } from "../../../api/shared";
import { getDashboardOperatorSession } from "../../detail-page-access";
import { getIndividualExperienceFeatures } from "../../../../lib/individual-experience";
import { getServerOperatorContext } from "../../../../lib/operator-context";
import LeaseDetailClient from "./lease-detail-client";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function LeaseDetailPage({ params }: PageProps): Promise<React.ReactElement> {
  const { id } = await params;
  const session = await getDashboardOperatorSession();
  const operatorContext = await getServerOperatorContext(session);
  const features = getIndividualExperienceFeatures(operatorContext.experience);
  const permissionResult = await requirePermission(session, Permission.VIEW_LEASE, createTeamFunctionsRepo());

  if (!permissionResult.success) {
    return <div className="p-8 text-red-600">Accès refusé à ce bail.</div>;
  }

  const tenantLeaseRepo = createTenantLeaseRepo();
  const documentRepo = createDocumentRepo();
  const propertyRepoResult = createRepositoryFromEnv();

  const [lease, scoped] = await Promise.all([
    tenantLeaseRepo.getLeaseById(id, session.organizationId),
    getScopedPortfolioData(session)
  ]);

  if (!lease || !scoped.leaseIds.has(id)) {
    return (
      <div className="p-8">
        <p className="text-gray-600">Bail introuvable</p>
        <Link href="/dashboard/leases" className="hh-btn hh-btn-ghost hh-btn-back mt-4">
          <UiIcon name="arrow-left" /> Retour aux baux
        </Link>
      </div>
    );
  }

  const [documents, tenant, unit] = await Promise.all([
    documentRepo.listDocuments({ organizationId: session.organizationId }),
    tenantLeaseRepo.getTenantById(lease.tenantId, session.organizationId),
    propertyRepoResult.success
      ? propertyRepoResult.data.getUnitById(lease.unitId, session.organizationId)
      : Promise.resolve(null)
  ]);

  const property = propertyRepoResult.success && unit
    ? await propertyRepoResult.data.getPropertyById(unit.propertyId, session.organizationId)
    : null;

  const availableDocuments = filterDocumentsByScope(documents, scoped);

  return (
    <LeaseDetailClient
      id={id}
      initialLease={lease}
      notices={await leaseHistory(session.organizationId, id).catch(() => [])}
      canRetry={(await requirePermission(session, Permission.EDIT_LEASE, createTeamFunctionsRepo())).success && lease.status === "active"}
      initialAvailableDocuments={availableDocuments}
      tenant={tenant}
      unit={unit}
      property={property}
      showMoveOutAction={features.leaseMoveOut}
    />
  );
}
