import UiIcon from "@/components/ui-icon";
import Link from "next/link";
import { Permission } from "@hhousing/api-contracts";
import { notFound } from "next/navigation";
import { requirePermission } from "../../../../api/organizations/permissions";
import MaintenanceDetailPanel from "../../../../components/maintenance-detail-panel";
import { requireDashboardSectionAccess } from "../../../../lib/dashboard-access";
import { getScopedPortfolioData } from "../../../../lib/operator-scope-portfolio";
import { createMaintenanceRepo, createTeamFunctionsRepo } from "../../../api/shared";

type MaintenanceDetailPageProps = {
  params: Promise<{ id: string }>;
};

export default async function MaintenanceDetailPage({ params }: MaintenanceDetailPageProps): Promise<React.ReactElement> {
  const { session } = await requireDashboardSectionAccess("services");
  const { id } = await params;
  const repository = createMaintenanceRepo();
  const [scoped, request, timeline, canUpdate] = await Promise.all([
    getScopedPortfolioData(session),
    repository.getMaintenanceRequestById(id, session.organizationId),
    repository.listMaintenanceRequestTimeline(id, session.organizationId),
    requirePermission(session, Permission.UPDATE_MAINTENANCE_STATUS, createTeamFunctionsRepo(), true)
  ]);

  if (!request || !scoped.unitIds.has(request.unitId)) {
    notFound();
  }

  const { resolveAccessibleMaintenancePhotoUrls } = await import(
    "../../../../lib/storage/maintenance-photos"
  );
  const requestWithSignedPhotos = {
    ...request,
    photoUrls: await resolveAccessibleMaintenancePhotoUrls(request.photoUrls, request.organizationId)
  };

  let unitLabel = request.unitId;
  for (const item of scoped.properties) {
    const unit = item.units.find((candidate) => candidate.id === request.unitId);
    if (unit) {
      unitLabel = `${item.property.name} · ${unit.unitNumber}`;
      break;
    }
  }

  const tenantName = request.tenantId
    ? scoped.leases.find((lease) => lease.tenantId === request.tenantId)?.tenantFullName ?? null
    : null;

  return (
    <div className="workspace-page workspace-workflow space-y-6">
      <Link href="/dashboard/maintenance" className="hh-btn hh-btn-ghost hh-btn-back">
        <UiIcon name="arrow-left" /> Retour aux demandes
      </Link>
      <MaintenanceDetailPanel
        request={requestWithSignedPhotos}
        timeline={timeline}
        unitLabel={unitLabel}
        tenantName={tenantName}
        canUpdate={canUpdate.success}
      />
    </div>
  );
}
