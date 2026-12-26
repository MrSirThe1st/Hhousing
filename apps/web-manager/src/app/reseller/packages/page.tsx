import EmptyState from "@/components/empty-state";
import StatusBadge from "@/components/status-badge";
import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";
import { loadResellerConsoleAccess } from "../../../lib/reseller/console-access";
import { CreatePackageForm } from "./create-package-form";
import { PackageEntitlementsForm } from "./package-entitlements-form";
import { PackageLifecycleForm } from "./package-lifecycle-form";

export default async function ResellerPackagesPage(): Promise<React.ReactElement> {
  const access = await loadResellerConsoleAccess("packages");
  if (!access.ok) {
    return <p className="text-sm text-slate-500">Permission offres requise.</p>;
  }

  const repo = createBrandResellerRepositoryFromEnv(process.env);
  const packages = await repo.listPackagesForReseller(access.session.resellerId);
  const usage = await repo.listResellerCommercialUsage(access.session.resellerId);
  const withEntitlements = await Promise.all(
    packages.map(async (pkg) => repo.getPackageWithEntitlements(pkg.id, access.session.resellerId))
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#010a19] dark:text-white">Offres</h1>
        <p className="mt-1 text-sm text-slate-500">
          Catalogue commercial. Les tarifs affichés sont indicatifs et n’impliquent aucun encaissement.
        </p>
      </div>

      <CreatePackageForm />

      <div className="space-y-4">
        {withEntitlements.filter(Boolean).length === 0 ? (
          <EmptyState title="Aucune offre pour le moment" />
        ) : (
          withEntitlements.map((item) => {
            if (!item) return null;
            const assigned = usage.rows.filter((row) => row.packageId === item.package.id).length;
            return (
              <div key={item.package.id} className="hh-card space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-medium text-[#010a19] dark:text-white">{item.package.name}</h2>
                    <p className="text-xs text-slate-400">
                      {item.package.code}
                      {item.package.isDefault ? " · offre par défaut" : ""}
                      {` · ${assigned} client${assigned > 1 ? "s" : ""}`}
                    </p>
                  </div>
                  <StatusBadge tone={item.package.status === "active" ? "positive" : "neutral"}>
                    {item.package.status === "active" ? "Disponible" : "Retirée"}
                  </StatusBadge>
                </div>
                {item.package.description ? (
                  <p className="text-sm text-slate-600 dark:text-slate-300">{item.package.description}</p>
                ) : null}
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Tarif indicatif :{" "}
                  {item.package.listPriceAmount == null
                    ? "non renseigné"
                    : `${item.package.listPriceAmount} ${item.package.listPriceCurrency} / ${
                        item.package.billingPeriod === "yearly" ? "an" : "mois"
                      }`}
                </p>
                <PackageLifecycleForm pkg={item.package} />
                <PackageEntitlementsForm packageId={item.package.id} entitlements={item.entitlements} />
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
