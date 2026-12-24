"use client";

import { StandardSelect } from "@/components/standard-select";

import EmptyState from "@/components/empty-state";
import StatusBadge from "@/components/status-badge";
import UiIcon from "@/components/ui-icon";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ResponsiveTable from "./responsive-table";
import type { TenantListItem, TenantManagementPanelProps } from "./tenant-management.types";

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return target.closest("a, button, input, select, textarea, [role='menu']") !== null;
}

export default function TenantManagementPanel({
  organizationId,
  tenants
}: TenantManagementPanelProps): React.ReactElement {
  const router = useRouter();
  const [displayMode, setDisplayMode] = useState<"table" | "cards">("table");
  const [leaseFilter, setLeaseFilter] = useState<"all" | "with-lease" | "without-lease">("all");
  const [message] = useState<string | null>(null);
  const [error] = useState<string | null>(null);

  const filteredTenants = useMemo(() => {
    return tenants.filter((item) => {
      if (leaseFilter === "with-lease") {
        return item.hasLease;
      }

      if (leaseFilter === "without-lease") {
        return !item.hasLease;
      }

      return true;
    });
  }, [leaseFilter, tenants]);

  const withLeaseCount = useMemo(() => tenants.filter((item) => item.hasLease).length, [tenants]);
  const withoutLeaseCount = tenants.length - withLeaseCount;
  const contactableCount = useMemo(
    () => tenants.filter((item) => Boolean(item.tenant.email || item.tenant.phone)).length,
    [tenants]
  );

  return (
    <div className="workspace-page space-y-6">
      <div className="workspace-heading">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#010a19]">Locataires</h1>
          <p className="mt-2 text-sm text-slate-500">
            {tenants.length} locataire(s), {withLeaseCount} avec bail actif ou en attente, {withoutLeaseCount} sans bail.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/dashboard/tenants/add"
            className="hh-btn hh-btn-primary"
          >
            <UiIcon name="plus" /> Ajouter un locataire
          </Link>
        </div>
      </div>

      <div className="flex items-center gap-8 border-b border-slate-200 pb-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">Locataires</p>
          <p className="text-xl font-semibold text-slate-900">{tenants.length}</p>
        </div>

        <div className="h-6 w-px bg-slate-200" />

        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">Avec bail</p>
          <p className="text-xl font-semibold text-slate-900">{withLeaseCount}</p>
        </div>

        <div className="h-6 w-px bg-slate-200" />

        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">Sans bail</p>
          <p className="text-xl font-semibold text-slate-900">{withoutLeaseCount}</p>
        </div>

        <div className="h-6 w-px bg-slate-200" />

        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">Contactables</p>
          <p className="text-xl font-semibold text-slate-900">{contactableCount}</p>
        </div>
      </div>

      <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="hidden sm:inline-flex w-fit rounded-xl border border-slate-200 bg-slate-50 p-1">
          <button
            type="button"
            onClick={() => setDisplayMode("table")}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
              displayMode === "table"
                ? "bg-white text-[#0063fe] shadow-sm ring-1 ring-slate-200"
                : "text-slate-600 hover:text-[#010a19]"
            }`}
          >
            Tableau
          </button>
          <button
            type="button"
            onClick={() => setDisplayMode("cards")}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
              displayMode === "cards"
                ? "bg-white text-[#0063fe] shadow-sm ring-1 ring-slate-200"
                : "text-slate-600 hover:text-[#010a19]"
            }`}
          >
            Cartes
          </button>
        </div>

        <label className="text-sm">
          <span className="mb-1.5 block font-medium text-slate-700">Statut du bail</span>
          <StandardSelect
            value={leaseFilter}
            onChange={(event) => setLeaseFilter(event.target.value as "all" | "with-lease" | "without-lease")}
            className="min-w-56 rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-[#0063fe] focus:ring-2 focus:ring-[#0063fe]/15"
          >
            <option value="all">Tous</option>
            <option value="with-lease">Avec bail</option>
            <option value="without-lease">Sans bail</option>
          </StandardSelect>
        </label>
      </div>

      {message ? (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {message}
        </div>
      ) : null}
      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {tenants.length === 0 ? (
        <EmptyState title="Aucun locataire" description="Ajoutez un locataire pour gérer ses coordonnées et préparer son bail.">
          <Link
            href="/dashboard/tenants/add"
            className="hh-btn hh-btn-primary mt-5"
          >
            <UiIcon name="plus" /> Ajouter un locataire
          </Link>
        </EmptyState>
      ) : filteredTenants.length === 0 ? (
        <EmptyState kind="filtered" description="Modifiez les filtres pour afficher d’autres locataires." />
      ) : (
        <ResponsiveTable<TenantListItem>
          framed
          mode={displayMode}
          keyExtractor={(item) => item.tenant.id}
          data={filteredTenants}
          onRowClick={(item) => router.push(`/dashboard/tenants/${item.tenant.id}`)}
          columns={[
            {
              header: "Nom",
              render: (item) => {
                const { tenant } = item;
                return (
                  <div className="flex items-center gap-3">
                    {tenant.photoUrl ? (
                      <img src={tenant.photoUrl} alt={tenant.fullName} className="h-9 w-9 rounded-full object-cover" />
                    ) : (
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 text-xs text-gray-500 font-semibold">
                        {tenant.fullName.substring(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <span className="font-semibold text-[#010a19] transition hover:text-[#0063fe] hover:underline">
                        {tenant.fullName}
                      </span>
                      {tenant.dateOfBirth ? (
                        <div className="text-xs font-normal text-slate-500">Né le {tenant.dateOfBirth}</div>
                      ) : null}
                    </div>
                  </div>
                );
              }
            },
            {
              header: "Statut",
              render: (item) => <LeaseStatusBadge hasLease={item.hasLease} />
            },
            {
              header: "E-mail",
              render: (item) => <span className="text-slate-600">{item.tenant.email ?? "—"}</span>
            },
            {
              header: "Téléphone",
              render: (item) => <span className="text-slate-600">{item.tenant.phone ?? "—"}</span>
            },
            {
              header: "Ajouté le",
              render: (item) => (
                <span className="text-slate-500">
                  {new Date(item.tenant.createdAtIso).toLocaleDateString("fr-FR")}
                </span>
              )
            }
          ]}
          renderMobileCard={(item) => {
            const { tenant } = item;
            return (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    {tenant.photoUrl ? (
                      <img src={tenant.photoUrl} alt={tenant.fullName} className="h-12 w-12 rounded-2xl object-cover" />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gray-100 text-sm text-gray-500 font-semibold">
                        {tenant.fullName.substring(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <h3 className="font-semibold text-[#010a19]">{tenant.fullName}</h3>
                      <p className="text-xs text-slate-500">
                        Ajouté le {new Date(tenant.createdAtIso).toLocaleDateString("fr-FR")}
                      </p>
                    </div>
                  </div>
                  <LeaseStatusBadge hasLease={item.hasLease} />
                </div>

                <div className="mt-4 space-y-2 text-sm text-slate-600">
                  <p><span className="font-medium text-[#010a19]">E-mail:</span> {tenant.email ?? "—"}</p>
                  <p><span className="font-medium text-[#010a19]">Téléphone:</span> {tenant.phone ?? "—"}</p>
                  <p><span className="font-medium text-[#010a19]">Date de naissance:</span> {tenant.dateOfBirth ?? "—"}</p>
                </div>

                <div className="mt-4 text-sm font-semibold text-[#0063fe] flex items-center justify-between">
                  <span>Ouvrir le dossier</span>
                  <span>→</span>
                </div>
              </div>
            );
          }}
        />
      )}
    </div>
  );
}

function LeaseStatusBadge({ hasLease }: { hasLease: boolean }): React.ReactElement {
  return (
    <StatusBadge tone={hasLease ? "positive" : "neutral"}>
      {hasLease ? "Avec bail" : "Sans bail"}
    </StatusBadge>
  );
}