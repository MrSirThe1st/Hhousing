import EmptyState from "@/components/empty-state";
import StatusBadge from "@/components/status-badge";
import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";
import { getServerAuthSession } from "../../lib/session";
import { ResellerCustomerSubscriptionControls } from "./customer-subscription-controls";

function subscriptionLabel(status: string): string {
  switch (status) {
    case "active":
      return "Actif";
    case "past_due":
      return "En retard";
    case "suspended":
      return "Suspendu";
    case "cancelled":
      return "Annulé";
    case "pending_activation":
      return "En attente d’activation";
    default:
      return status;
  }
}

export default async function ResellerCustomersPage(): Promise<React.ReactElement> {
  const session = await getServerAuthSession();
  if (session?.role !== "reseller_admin") {
    return <p className="text-sm text-slate-500">Accès partenaire requis.</p>;
  }

  const repo = createBrandResellerRepositoryFromEnv(process.env);
  const usage = await repo.listResellerCommercialUsage(session.resellerId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#010a19] dark:text-white">Clients</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Usage commercial du portefeuille (biens / unités). Aucune donnée opérationnelle
          ou financière détaillée.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="hh-card hh-kpi">
          <p className="text-xs uppercase tracking-wide text-slate-500">Organisations</p>
          <p className="mt-1 text-2xl font-semibold text-[#010a19] dark:text-white">
            {usage.organizationCount}
          </p>
        </div>
        <div className="hh-card hh-kpi">
          <p className="text-xs uppercase tracking-wide text-slate-500">Biens</p>
          <p className="mt-1 text-2xl font-semibold text-[#010a19] dark:text-white">
            {usage.propertyCount}
          </p>
        </div>
        <div className="hh-card hh-kpi">
          <p className="text-xs uppercase tracking-wide text-slate-500">Unités</p>
          <p className="mt-1 text-2xl font-semibold text-[#010a19] dark:text-white">
            {usage.unitCount}
          </p>
        </div>
      </div>

      <div className="hh-table-frame overflow-x-auto">
        <table className="hh-table">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3">Organisation</th>
              <th className="px-4 py-3">Offre</th>
              <th className="px-4 py-3">Abonnement</th>
              <th className="hh-number px-4 py-3">Biens</th>
              <th className="hh-number px-4 py-3">Unités</th>
              <th className="px-4 py-3">Statut abonnement</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {usage.rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  <EmptyState title="Aucun client" />
                </td>
              </tr>
            ) : (
              usage.rows.map((row) => (
                <tr key={row.organizationId}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-[#010a19] dark:text-white">
                      {row.organizationName}
                    </p>
                    <p className="text-xs text-slate-400">{row.organizationId}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {row.packageName}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    <StatusBadge tone={row.subscriptionStatus === "active" ? "positive"
                      : row.subscriptionStatus === "pending_activation" ? "pending"
                      : ["past_due", "suspended"].includes(row.subscriptionStatus) ? "negative" : "neutral"}>
                      {subscriptionLabel(row.subscriptionStatus)}
                    </StatusBadge>
                  </td>
                  <td className="hh-number px-4 py-3 text-slate-600 dark:text-slate-300">
                    {row.propertyCount}
                  </td>
                  <td className="hh-number px-4 py-3 text-slate-600 dark:text-slate-300">
                    {row.unitCount}
                  </td>
                  <td className="px-4 py-3">
                    <ResellerCustomerSubscriptionControls
                      organizationId={row.organizationId}
                      currentStatus={row.subscriptionStatus}
                    />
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
