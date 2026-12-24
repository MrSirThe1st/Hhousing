import UiIcon from "@/components/ui-icon";
import Link from "next/link";
import { createTenantLeaseRepo } from "../../../api/shared";
import { getScopedPortfolioData } from "../../../../lib/operator-scope-portfolio";
import { loadTenantMobileAccess } from "../../../../lib/tenant-mobile-access-load";
import { getDashboardOperatorSession } from "../../detail-page-access";
import TenantDetailClient from "./tenant-detail-client";

type PageProps = {
  params: Promise<{ id: string }>;
};

function canAccessTenantInCurrentScope(
  tenantId: string,
  scopedTenantIds: Set<string>,
  organizationLeases: Array<{ tenantId: string }>
): boolean {
  if (scopedTenantIds.has(tenantId)) {
    return true;
  }

  return !organizationLeases.some((lease) => lease.tenantId === tenantId);
}

export default async function TenantDetailPage({ params }: PageProps): Promise<React.ReactElement> {
  const { id } = await params;
  const session = await getDashboardOperatorSession();
  const repository = createTenantLeaseRepo();
  const tenant = await repository.getTenantById(id, session.organizationId);

  if (!tenant) {
    return <div className="p-8"><p className="text-gray-600">Locataire introuvable</p><Link href="/dashboard/tenants" className="hh-btn hh-btn-ghost hh-btn-back mt-4"><UiIcon name="arrow-left" /> Retour aux locataires</Link></div>;
  }

  const scoped = await getScopedPortfolioData(session);
  const organizationLeases = await repository.listLeasesByOrganization(session.organizationId);
  const tenantLeases = organizationLeases.filter((lease) => lease.tenantId === id);
  if (!canAccessTenantInCurrentScope(id, scoped.tenantIds, organizationLeases)) {
    return <div className="p-8"><p className="text-gray-600">Locataire introuvable</p><Link href="/dashboard/tenants" className="hh-btn hh-btn-ghost hh-btn-back mt-4"><UiIcon name="arrow-left" /> Retour aux locataires</Link></div>;
  }

  const mobileAccess = await loadTenantMobileAccess(session.organizationId, tenant, tenantLeases);

  return (
    <TenantDetailClient
      id={id}
      initialTenant={tenant}
      mobileAccess={mobileAccess}
    />
  );
}
