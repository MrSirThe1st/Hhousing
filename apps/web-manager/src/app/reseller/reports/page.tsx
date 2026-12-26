import EmptyState from "@/components/empty-state";
import { StandardSelect } from "@/components/standard-select";
import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";
import { loadResellerConsoleAccess } from "../../../lib/reseller/console-access";
import { subscriptionLabel } from "../../../lib/reseller/labels";

export default async function ResellerReportsPage({
  searchParams
}: {
  searchParams: Promise<{ status?: string }>;
}): Promise<React.ReactElement> {
  const access = await loadResellerConsoleAccess("reports");
  if (!access.ok) {
    return <p className="text-sm text-slate-500">Permission rapports requise.</p>;
  }
  const params = await searchParams;
  const repo = createBrandResellerRepositoryFromEnv(process.env);
  const report = await repo.getResellerCommercialReport(access.session.resellerId);
  const status = params.status?.trim() ?? "";
  const customers = status
    ? report.customers.filter((row) => row.subscriptionStatus === status)
    : report.customers;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-[#010a19] dark:text-white">Rapports</h1>
          <p className="mt-1 text-sm text-slate-500">
            Usage commercial uniquement. Distinct des rapports financiers de gestion immobilière.
          </p>
        </div>
        <a
          href={`/api/reseller/reports?format=csv${status ? `&status=${encodeURIComponent(status)}` : ""}`}
          className="hh-btn hh-btn-primary"
        >
          Exporter CSV
        </a>
      </div>

      <form method="get" className="flex gap-3">
        <StandardSelect name="status" defaultValue={status} className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0d1526]">
          <option value="">Tous les statuts</option>
          <option value="active">Actif</option>
          <option value="past_due">En retard</option>
          <option value="suspended">Suspendu</option>
          <option value="cancelled">Annulé</option>
          <option value="pending_activation">En attente</option>
        </StandardSelect>
        <button type="submit" className="hh-btn hh-btn-primary hh-btn-admin">Filtrer</button>
      </form>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="hh-card hh-kpi"><p className="text-xs text-slate-500">Clients facturables</p><p className="mt-2 text-2xl font-semibold">{report.billableCustomers}</p></div>
        <div className="hh-card hh-kpi"><p className="text-xs text-slate-500">Organisation interne</p><p className="mt-2 text-2xl font-semibold">{report.complimentaryOrganizations}</p></div>
        <div className="hh-card hh-kpi"><p className="text-xs text-slate-500">Biens</p><p className="mt-2 text-2xl font-semibold">{report.propertyCount}</p></div>
        <div className="hh-card hh-kpi"><p className="text-xs text-slate-500">Unités</p><p className="mt-2 text-2xl font-semibold">{report.unitCount}</p></div>
      </div>

      <section className="hh-card">
        <h2 className="text-lg font-semibold">Répartition des abonnements</h2>
        <ul className="mt-3 space-y-1 text-sm">
          {report.subscriptionDistribution.map((row) => (
            <li key={row.status} className="flex justify-between">
              <span>{subscriptionLabel(row.status)}</span>
              <span>{row.count}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="hh-card">
        <h2 className="text-lg font-semibold">Adoption des offres</h2>
        <ul className="mt-3 space-y-1 text-sm">
          {report.packageAdoption.map((row) => (
            <li key={row.packageId} className="flex justify-between">
              <span>{row.packageName}</span>
              <span>{row.customerCount} clients · {row.propertyCount} biens · {row.unitCount} unités</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="hh-card">
        <h2 className="text-lg font-semibold">Croissance</h2>
        {report.customerGrowth.length === 0 ? (
          <EmptyState title="Aucune donnée de croissance" />
        ) : (
          <ul className="mt-3 space-y-1 text-sm">
            {report.customerGrowth.map((row) => (
              <li key={row.month} className="flex justify-between">
                <span>{row.month}</span>
                <span>{row.count}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="hh-table-frame overflow-x-auto">
        <table className="hh-table">
          <thead>
            <tr>
              <th className="px-4 py-3">Client</th>
              <th className="px-4 py-3">Offre</th>
              <th className="px-4 py-3">Statut</th>
              <th className="hh-number px-4 py-3">Biens</th>
              <th className="hh-number px-4 py-3">Unités</th>
            </tr>
          </thead>
          <tbody>
            {customers.map((row) => (
              <tr key={row.organizationId}>
                <td className="px-4 py-3">{row.organizationName}</td>
                <td className="px-4 py-3">{row.packageName}</td>
                <td className="px-4 py-3">{subscriptionLabel(row.subscriptionStatus)}</td>
                <td className="hh-number px-4 py-3">{row.propertyCount}</td>
                <td className="hh-number px-4 py-3">{row.unitCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
