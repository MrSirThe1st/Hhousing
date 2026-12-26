import Link from "next/link";
import EmptyState from "@/components/empty-state";
import StatusBadge from "@/components/status-badge";
import { StandardSelect } from "@/components/standard-select";
import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";
import { loadResellerConsoleAccess } from "../../../lib/reseller/console-access";
import { subscriptionLabel, subscriptionTone } from "../../../lib/reseller/labels";
import { ResellerCustomerSubscriptionControls } from "../customer-subscription-controls";

export default async function ResellerSubscriptionsPage({
  searchParams
}: {
  searchParams: Promise<{ search?: string; status?: string }>;
}): Promise<React.ReactElement> {
  const access = await loadResellerConsoleAccess("commercial");
  if (!access.ok) {
    return <p className="text-sm text-slate-500">Accès commercial requis.</p>;
  }
  const params = await searchParams;
  const repo = createBrandResellerRepositoryFromEnv(process.env);
  const usage = await repo.listResellerCommercialUsage(access.session.resellerId);
  const search = params.search?.trim().toLowerCase() ?? "";
  const status = params.status?.trim() ?? "";
  const rows = usage.rows.filter((row) => {
    const matchesSearch = !search || row.organizationName.toLowerCase().includes(search);
    const matchesStatus = !status || row.subscriptionStatus === status;
    return matchesSearch && matchesStatus;
  });
  const canMutate = access.assignment.isPrincipal || access.assignment.permissions.customers;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#010a19] dark:text-white">Abonnements</h1>
        <p className="mt-1 text-sm text-slate-500">
          Suivi commercial des abonnements clients. Distinct de la relation de gros entre Haraka et le revendeur. Aucun paiement n’est collecté ici.
        </p>
      </div>
      <form className="flex flex-col gap-3 sm:flex-row" method="get">
        <input type="search" name="search" defaultValue={params.search ?? ""} placeholder="Rechercher un client…" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0d1526]" />
        <StandardSelect name="status" defaultValue={status} className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0d1526]">
          <option value="">Tous les statuts</option>
          <option value="pending_activation">En attente d’activation</option>
          <option value="active">Actif</option>
          <option value="past_due">En retard</option>
          <option value="suspended">Suspendu</option>
          <option value="cancelled">Annulé</option>
        </StandardSelect>
        <button type="submit" className="hh-btn hh-btn-primary hh-btn-admin">Filtrer</button>
      </form>
      <div className="hh-table-frame overflow-x-auto">
        <table className="hh-table">
          <thead>
            <tr>
              <th className="px-4 py-3">Client</th>
              <th className="px-4 py-3">Offre</th>
              <th className="px-4 py-3">Statut</th>
              <th className="px-4 py-3">Début</th>
              <th className="px-4 py-3">Fin / renouvellement</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8">
                  <EmptyState kind={search || status ? "filtered" : "empty"} title="Aucun abonnement" />
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.organizationId}>
                  <td className="px-4 py-3">
                    <Link href={`/reseller/clients/${row.organizationId}`} className="font-medium hover:underline">
                      {row.organizationName}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{row.packageName}</td>
                  <td className="px-4 py-3">
                    <StatusBadge tone={subscriptionTone(row.subscriptionStatus)}>
                      {subscriptionLabel(row.subscriptionStatus)}
                    </StatusBadge>
                  </td>
                  <td className="px-4 py-3">
                    {row.subscriptionStartsAtIso
                      ? new Date(row.subscriptionStartsAtIso).toLocaleDateString("fr-FR")
                      : "—"}
                  </td>
                  <td className="px-4 py-3">
                    {row.subscriptionEndsAtIso
                      ? new Date(row.subscriptionEndsAtIso).toLocaleDateString("fr-FR")
                      : "—"}
                  </td>
                  <td className="px-4 py-3">
                    {canMutate ? (
                      <ResellerCustomerSubscriptionControls
                        organizationId={row.organizationId}
                        currentStatus={row.subscriptionStatus}
                      />
                    ) : (
                      "—"
                    )}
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
