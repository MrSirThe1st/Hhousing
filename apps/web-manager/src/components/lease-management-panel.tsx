"use client";

import { frenchDate } from "@/lib/display-date";
import EmptyState from "@/components/empty-state";
import StatusBadge from "@/components/status-badge";
import UiIcon from "@/components/ui-icon";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ResponsiveTable from "./responsive-table";
import type { LeaseStatus } from "@hhousing/domain";
import type { LeaseManagementPanelProps } from "./tenant-management.types";

const STATUS_LABELS: Record<string, string> = {
  active: "Actif",
  ended: "Terminé",
  pending: "En attente"
};

export default function LeaseManagementPanel({
  leases,
  statusCounts
}: LeaseManagementPanelProps): React.ReactElement {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState<LeaseStatus | "all">("all");
  const activeCount = useMemo(
    () => statusCounts?.active ?? leases.filter((lease) => lease.status === "active").length,
    [leases, statusCounts]
  );
  const pendingCount = useMemo(
    () => statusCounts?.pending ?? leases.filter((lease) => lease.status === "pending").length,
    [leases, statusCounts]
  );
  const endedCount = useMemo(
    () => statusCounts?.ended ?? leases.filter((lease) => lease.status === "ended").length,
    [leases, statusCounts]
  );
  const totalCount = statusCounts?.total ?? leases.length;

  const filteredLeases = useMemo(() => {
    if (statusFilter === "all") return leases;
    return leases.filter(lease => lease.status === statusFilter);
  }, [leases, statusFilter]);

  return (
    <div className="workspace-page space-y-6">
      <div className="workspace-heading">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#010a19]">Baux</h1>
          <p className="mt-2 text-sm text-slate-500">
            {totalCount} bail(x), {activeCount} actif(s), {pendingCount} en attente, {endedCount} terminé(s).
          </p>
        </div>
        <Link href="/dashboard/leases/move-in" className="hh-btn hh-btn-primary">
          <UiIcon name="plus" /> Enregistrer un locataire
        </Link>
      </div>

      <div className="flex items-center gap-8 border-b border-slate-200 pb-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">Total</p>
          <p className="text-xl font-semibold text-slate-900">{totalCount}</p>
        </div>

        <div className="h-6 w-px bg-slate-200" />

        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">Actifs</p>
          <p className="text-xl font-semibold text-slate-900">{activeCount}</p>
        </div>

        <div className="h-6 w-px bg-slate-200" />

        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">En attente</p>
          <p className="text-xl font-semibold text-slate-900">{pendingCount}</p>
        </div>

        <div className="h-6 w-px bg-slate-200" />

        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">Terminés</p>
          <p className="text-xl font-semibold text-slate-900">{endedCount}</p>
        </div>
      </div>

      {leases.length === 0 ? (
        <EmptyState title="Aucun bail" description="Créez un premier bail pour commencer le suivi des locations." />
      ) : (
        <div className="hh-table-frame overflow-hidden">
          <div className="hh-tabs">
            <button
              onClick={() => setStatusFilter("all")}
              aria-pressed={statusFilter === "all"}
            >
              Tous ({leases.length})
            </button>
            <button
              onClick={() => setStatusFilter("active")}
              aria-pressed={statusFilter === "active"}
            >
              Actifs ({activeCount})
            </button>
            <button
              onClick={() => setStatusFilter("ended")}
              aria-pressed={statusFilter === "ended"}
            >
              Terminés ({endedCount})
            </button>
            <button
              onClick={() => setStatusFilter("pending")}
              aria-pressed={statusFilter === "pending"}
            >
              En attente ({pendingCount})
            </button>
          </div>

          <ResponsiveTable<any>
            keyExtractor={(lease) => lease.id}
            data={filteredLeases}
            emptyState={<EmptyState kind="filtered" description="Modifiez les filtres pour élargir la recherche." />}
            onRowClick={(lease) => router.push(`/dashboard/leases/${lease.id}`)}
            columns={[
              {
                header: "Locataire",
                render: (lease) => (
                  <span className="font-semibold text-[#10213d] hover:text-[#0063fe] hover:underline">
                    {lease.tenantFullName}
                  </span>
                )
              },
              {
                header: "Début",
                render: (lease) => <span className="text-slate-600">{frenchDate(lease.startDate)}</span>
              },
              {
                header: "Fin",
                render: (lease) => <span className="text-slate-600">{lease.endDate ? frenchDate(lease.endDate) : "Ouvert"}</span>
              },
              {
                header: "Loyer",
                className: "text-right",
                render: (lease) => (
                  <span className="text-slate-600">
                    {lease.monthlyRentAmount.toLocaleString("fr-FR")} {lease.currencyCode}
                  </span>
                )
              },
              {
                header: "Statut",
                render: (lease) => (
                  <StatusBadge tone={lease.status === "active" ? "positive" : lease.status === "pending" ? "pending" : "neutral"}>{STATUS_LABELS[lease.status] ?? lease.status}</StatusBadge>
                )
              }
            ]}
            renderMobileCard={(lease) => (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="font-semibold text-[#010a19]">{lease.tenantFullName}</h3>
                    <p className="text-xs text-slate-500">Dates: {frenchDate(lease.startDate)} à {lease.endDate ? frenchDate(lease.endDate) : "Ouvert"}</p>
                  </div>
                  <StatusBadge tone={lease.status === "active" ? "positive" : lease.status === "pending" ? "pending" : "neutral"}>{STATUS_LABELS[lease.status] ?? lease.status}</StatusBadge>
                </div>
                <div className="flex justify-between items-center text-xs text-slate-500 pt-2 border-t border-slate-100">
                  <span>Loyer Mensuel</span>
                  <span className="font-bold text-[#010a19]">
                    {lease.monthlyRentAmount.toLocaleString("fr-FR")} {lease.currencyCode}
                  </span>
                </div>
              </div>
            )}
          />
        </div>
      )}
    </div>
  );
}