import StatusBadge from "@/components/status-badge";
import EmptyState from "@/components/empty-state";
import Link from "next/link";
import { Permission } from "@hhousing/api-contracts";
import type { MaintenanceStatus } from "@hhousing/domain";
import { requirePermission } from "../../../api/organizations/permissions";
import MaintenanceCreateForm, { type MaintenanceUnitOption } from "../../../components/maintenance-create-form";
import ReadOnlyBanner from "../../../components/read-only-banner";
import { requireDashboardSectionAccess } from "../../../lib/dashboard-access";
import { maintenancePriorityLabel, maintenanceStatusLabel } from "../../../lib/maintenance-labels";
import { filterMaintenanceRequestsByScope, getScopedPortfolioData } from "../../../lib/operator-scope-portfolio";
import { createMaintenanceRepo, createTeamFunctionsRepo } from "../../api/shared";

const STATUS_FILTERS: Array<{ value: "all" | MaintenanceStatus; label: string }> = [
  { value: "all", label: "Toutes" },
  { value: "open", label: "Ouvertes" },
  { value: "in_progress", label: "En cours" },
  { value: "resolved", label: "Résolues" },
  { value: "cancelled", label: "Annulées" }
];

type MaintenancePageProps = {
  searchParams?: Promise<{ status?: string }>;
};

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleDateString("fr-FR");
}

export default async function MaintenancePage({ searchParams }: MaintenancePageProps): Promise<React.ReactElement> {
  const { session, access } = await requireDashboardSectionAccess("services");
  const params = await searchParams;
  const status = STATUS_FILTERS.some((item) => item.value === params?.status) ? params?.status ?? "all" : "all";
  const [scoped, requests, canCreate] = await Promise.all([
    getScopedPortfolioData(session),
    createMaintenanceRepo().listMaintenanceRequests({
      organizationId: session.organizationId,
      status: status === "all" ? undefined : status,
      limit: 50
    }),
    requirePermission(session, Permission.MANAGE_MAINTENANCE, createTeamFunctionsRepo(), true)
  ]);

  const visible = filterMaintenanceRequestsByScope(requests, scoped);
  const unitLabels = new Map<string, string>();
  const tenantNames = new Map<string, string>();
  const units: MaintenanceUnitOption[] = [];

  for (const item of scoped.properties) {
    for (const unit of item.units) {
      const lease = scoped.leases.find((candidate) => candidate.unitId === unit.id && candidate.status === "active")
        ?? scoped.leases.find((candidate) => candidate.unitId === unit.id);
      unitLabels.set(unit.id, `${item.property.name} · ${unit.unitNumber}`);
      if (lease) {
        tenantNames.set(lease.tenantId, lease.tenantFullName);
      }
      units.push({
        id: unit.id,
        label: `${item.property.name} · ${unit.unitNumber}`,
        tenantId: lease?.tenantId ?? null,
        tenantName: lease?.tenantFullName ?? null
      });
    }
  }

  return (
    <div className="workspace-page space-y-6">
      {!access.servicesWritable ? <ReadOnlyBanner /> : null}
      <div className="workspace-heading">
        <div>
          <h1 className="text-2xl font-semibold text-[#010a19] dark:text-white">Maintenance</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Demandes signalées par les locataires, et suivi des interventions.
          </p>
        </div>
        {canCreate.success && units.length > 0 ? <MaintenanceCreateForm units={units} /> : null}
      </div>

      <div className="hh-tabs">
        {STATUS_FILTERS.map((filter) => {
          const href = filter.value === "all" ? "/dashboard/maintenance" : `/dashboard/maintenance?status=${filter.value}`;
          const active = status === filter.value;
          return (
            <Link
              key={filter.value}
              href={href}
              aria-current={active ? "page" : undefined}
            >
              {filter.label}
            </Link>
          );
        })}
      </div>

      {visible.length === 0 ? (
        <EmptyState kind={status === "all" ? "empty" : "filtered"} title={status === "all" ? "Aucune demande" : "Aucun résultat"} />
      ) : (
        <div className="hh-table-frame overflow-x-auto">
          <table className="hh-table">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-900/40">
              <tr>
                <th className="px-4 py-3">Demande</th>
                <th className="px-4 py-3">Logement</th>
                <th className="px-4 py-3">Priorité</th>
                <th className="px-4 py-3">Statut</th>
                <th className="px-4 py-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {visible.map((request) => (
                <tr key={request.id}>
                  <td className="px-4 py-3">
                    <Link href={`/dashboard/maintenance/${request.id}`} className="font-semibold text-[#010a19] hover:text-[#0063fe] dark:text-white">
                      {request.title}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {request.tenantId ? tenantNames.get(request.tenantId) ?? "Locataire" : "Gestionnaire"}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{unitLabels.get(request.unitId) ?? request.unitId}</td>
                  <td className="px-4 py-3">{maintenancePriorityLabel(request.priority)}</td>
                  <td className="px-4 py-3"><StatusBadge tone={request.status === "resolved" ? "positive" : request.status === "cancelled" ? "neutral" : "pending"}>{maintenanceStatusLabel(request.status)}</StatusBadge></td>
                  <td className="px-4 py-3 text-slate-500">{formatDate(request.createdAtIso)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
