import StatusBadge from "@/components/status-badge";
import EmptyState from "@/components/empty-state";
import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";
import { getServerAuthSession } from "../../../lib/session";
import { CreateProvisioningForm } from "./create-provisioning-form";

function statusLabel(status: string): string {
  switch (status) {
    case "requested":
      return "Demandée";
    case "approved_commercial":
      return "Approuvée";
    case "provisioning":
      return "En cours";
    case "activated":
      return "Activée";
    case "rejected":
      return "Rejetée";
    case "cancelled":
      return "Annulée";
    default:
      return status;
  }
}

export default async function ResellerProvisioningPage(): Promise<React.ReactElement> {
  const session = await getServerAuthSession();
  if (session?.role !== "reseller_admin") {
    return <p className="text-sm text-slate-500">Accès partenaire requis.</p>;
  }

  const repo = createBrandResellerRepositoryFromEnv(process.env);
  const [packages, requests] = await Promise.all([
    repo.listPackagesForReseller(session.resellerId),
    repo.listProvisioningRequests({ resellerId: session.resellerId, limit: 100 })
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#010a19] dark:text-white">
          Provisionnement
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Demandez la création technique d&apos;une organisation cliente. Haraka
          (plateforme) assure la mise en service.
        </p>
      </div>

      <CreateProvisioningForm
        packages={packages.map((pkg) => ({
          id: pkg.id,
          name: pkg.name,
          code: pkg.code
        }))}
      />

      <div className="hh-table-frame overflow-x-auto">
        <table className="hh-table">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3">Organisation</th>
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3">Statut</th>
              <th className="px-4 py-3">Créée</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {requests.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                  <EmptyState title="Aucune demande" />
                </td>
              </tr>
            ) : (
              requests.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-[#010a19] dark:text-white">
                      {row.organizationName}
                    </p>
                    <p className="text-xs text-slate-400">{row.id}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {row.contactEmail}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    <StatusBadge tone={["activated", "approved_commercial"].includes(row.status) ? "positive"
                      : ["requested", "provisioning"].includes(row.status) ? "pending"
                      : row.status === "rejected" ? "negative" : "neutral"}>
                      {statusLabel(row.status)}
                    </StatusBadge>
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {new Date(row.createdAtIso).toLocaleString("fr-FR")}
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
