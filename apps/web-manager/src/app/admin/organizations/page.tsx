import { StandardSelect } from "@/components/standard-select";
import EmptyState from "@/components/empty-state";
import StatusBadge from "@/components/status-badge";
import UiIcon from "@/components/ui-icon";
import Link from "next/link";
import { createPlatformAdminRepositoryFromEnv } from "@hhousing/data-access";
import type { OrganizationPlatformStatus } from "@hhousing/data-access";
import OrganizationVerificationBadge from "../../../components/organization-verification-badge";

function statusLabel(status: OrganizationPlatformStatus): string {
  return status === "suspended" ? "Suspendue" : "Active";
}

export default async function AdminOrganizationsPage({
  searchParams
}: {
  searchParams: Promise<{ search?: string; status?: string }>;
}): Promise<React.ReactElement> {
  const params = await searchParams;
  const status =
    params.status === "active" || params.status === "suspended" ? params.status : null;

  const repo = createPlatformAdminRepositoryFromEnv(process.env);
  const organizations = await repo.listOrganizations({
    search: params.search ?? null,
    status,
    limit: 100
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-[#010a19] dark:text-white">Organisations</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Toutes les organisations de la plateforme
        </p>
      </div>

      <form className="flex flex-col gap-3 sm:flex-row" method="get">
        <input
          type="search" aria-label="Rechercher par nom ou ID"
          name="search"
          defaultValue={params.search ?? ""}
          placeholder="Rechercher par nom ou ID…"
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0d1526] dark:text-white"
        />
        <StandardSelect
          name="status"
          defaultValue={status ?? ""}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0d1526] dark:text-white"
        >
          <option value="">Tous les statuts</option>
          <option value="active">Actives</option>
          <option value="suspended">Suspendues</option>
        </StandardSelect>
        <button
          type="submit"
          className="hh-btn hh-btn-primary hh-btn-admin"
        >
          <UiIcon name="filter" /> Filtrer
        </button>
      </form>

      <div className="hh-table-frame overflow-x-auto">
        <table className="hh-table">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3">Organisation</th>
              <th className="hh-number px-4 py-3">Membres</th>
              <th className="hh-number px-4 py-3">Biens</th>
              <th className="px-4 py-3">Statut</th>
              <th className="px-4 py-3"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {organizations.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  {params.search || status ? <EmptyState kind="filtered" description="Modifiez la recherche ou le statut." /> : <EmptyState title="Aucune organisation" />}
                </td>
              </tr>
            ) : (
              organizations.map((org) => (
                <tr key={org.id}>
                  <td className="px-4 py-3">
                    <p className="flex items-center gap-1 font-medium text-[#010a19] dark:text-white">
                      <span>{org.name}</span>
                      <OrganizationVerificationBadge verified={org.verificationStatus === "verified"} />
                    </p>
                    <p className="text-xs text-slate-400">{org.id}</p>
                    {org.orgKind === "platform_operating" || org.orgKind === "reseller_operating" ? (
                      <p className="text-xs font-medium text-amber-700 dark:text-amber-300">Organisation interne</p>
                    ) : null}
                  </td>
                  <td className="hh-number px-4 py-3 text-slate-600 dark:text-slate-300">{org.memberCount}</td>
                  <td className="hh-number px-4 py-3 text-slate-600 dark:text-slate-300">{org.propertyCount}</td>
                  <td className="px-4 py-3">
                    <StatusBadge tone={org.status === "suspended" ? "negative" : org.status === "active" ? "positive" : "neutral"}>{statusLabel(org.status)}</StatusBadge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/admin/organizations/${org.id}`}
                      className="hh-btn hh-btn-ghost hh-btn-sm hh-btn-muted"
                    >
                      <UiIcon name="eye" /> Détail
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
