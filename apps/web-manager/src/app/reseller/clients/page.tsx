import Link from "next/link";
import EmptyState from "@/components/empty-state";
import StatusBadge from "@/components/status-badge";
import { StandardSelect } from "@/components/standard-select";
import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";
import { loadResellerConsoleAccess } from "../../../lib/reseller/console-access";
import { subscriptionLabel, subscriptionTone } from "../../../lib/reseller/labels";
import { CreateProvisioningForm } from "../provisioning/create-provisioning-form";

export default async function ResellerClientsPage({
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
  const [usage, packages, requests] = await Promise.all([
    repo.listResellerCommercialUsage(access.session.resellerId),
    repo.listPackagesForReseller(access.session.resellerId),
    repo.listProvisioningRequests({ resellerId: access.session.resellerId, limit: 50 })
  ]);

  const search = params.search?.trim().toLowerCase() ?? "";
  const status = params.status?.trim() ?? "";
  const rows = usage.rows.filter((row) => {
    const matchesSearch =
      !search
      || row.organizationName.toLowerCase().includes(search)
      || row.organizationId.toLowerCase().includes(search);
    const matchesStatus = !status || row.subscriptionStatus === status;
    return matchesSearch && matchesStatus;
  });

  const canProvision = access.assignment.isPrincipal || access.assignment.permissions.customers;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-[#010a19] dark:text-white">Clients</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Annuaire commercial. Aucune donnée locative, financière ou documentaire n’est affichée.
          </p>
        </div>
        <Link href="/reseller/invitations" className="hh-btn hh-btn-primary">
          Inviter un client
        </Link>
      </div>

      <form className="flex flex-col gap-3 sm:flex-row" method="get">
        <input
          type="search"
          name="search"
          defaultValue={params.search ?? ""}
          placeholder="Rechercher par nom ou ID…"
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0d1526] dark:text-white"
        />
        <StandardSelect
          name="status"
          defaultValue={status}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0d1526] dark:text-white"
        >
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
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-900/40">
            <tr>
              <th className="px-4 py-3">Organisation</th>
              <th className="px-4 py-3">Offre</th>
              <th className="px-4 py-3">Abonnement</th>
              <th className="hh-number px-4 py-3">Biens</th>
              <th className="hh-number px-4 py-3">Unités</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8">
                  <EmptyState kind={search || status ? "filtered" : "empty"} title="Aucun client" />
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.organizationId}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-[#010a19] dark:text-white">{row.organizationName}</p>
                    <p className="text-xs text-slate-400">{row.organizationId}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{row.packageName}</td>
                  <td className="px-4 py-3">
                    <StatusBadge tone={subscriptionTone(row.subscriptionStatus)}>
                      {subscriptionLabel(row.subscriptionStatus)}
                    </StatusBadge>
                  </td>
                  <td className="hh-number px-4 py-3">{row.propertyCount}</td>
                  <td className="hh-number px-4 py-3">{row.unitCount}</td>
                  <td className="px-4 py-3 text-right">
                    <Link href={`/reseller/clients/${row.organizationId}`} className="text-sm text-[#0063fe] hover:underline">
                      Fiche
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {canProvision ? (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-[#010a19] dark:text-white">Provisionnement</h2>
          <p className="text-sm text-slate-500">
            Demandez la création technique d’une organisation. La plateforme assure la mise en service.
          </p>
          <CreateProvisioningForm
            packages={packages
              .filter((pkg) => pkg.status === "active")
              .map((pkg) => ({ id: pkg.id, name: pkg.name, code: pkg.code }))}
          />
          <div className="hh-table-frame overflow-x-auto">
            <table className="hh-table">
              <thead>
                <tr>
                  <th className="px-4 py-3">Organisation</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Statut</th>
                </tr>
              </thead>
              <tbody>
                {requests.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-6">
                      <EmptyState title="Aucune demande" />
                    </td>
                  </tr>
                ) : (
                  requests.map((row) => (
                    <tr key={row.id}>
                      <td className="px-4 py-3">{row.organizationName}</td>
                      <td className="px-4 py-3">{row.contactEmail}</td>
                      <td className="px-4 py-3">{row.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
