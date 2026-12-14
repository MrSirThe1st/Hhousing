import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";
import { getServerAuthSession } from "../../../lib/session";
import { CreatePackageForm } from "./create-package-form";
import { PackageEntitlementsForm } from "./package-entitlements-form";

export default async function ResellerPackagesPage(): Promise<React.ReactElement> {
  const session = await getServerAuthSession();
  if (session?.role !== "reseller_admin") {
    return <p className="text-sm text-slate-500">Accès partenaire requis.</p>;
  }

  const repo = createBrandResellerRepositoryFromEnv(process.env);
  const packages = await repo.listPackagesForReseller(session.resellerId);
  const withEntitlements = await Promise.all(
    packages.map(async (pkg) => {
      const detail = await repo.getPackageWithEntitlements(pkg.id, session.resellerId);
      return detail;
    })
  );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-[#010a19] dark:text-white">Offres</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Packages commerciaux et modules activés pour vos clients.
        </p>
      </div>

      <CreatePackageForm />

      <div className="space-y-4">
        {withEntitlements.filter(Boolean).length === 0 ? (
          <p className="text-sm text-slate-500">Aucune offre pour le moment.</p>
        ) : (
          withEntitlements.map((item) => {
            if (!item) {
              return null;
            }
            return (
              <div
                key={item.package.id}
                className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0d1526]"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-medium text-[#010a19] dark:text-white">
                      {item.package.name}
                    </h2>
                    <p className="text-xs text-slate-400">
                      {item.package.code} · {item.package.status}
                    </p>
                  </div>
                </div>
                {item.package.description ? (
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                    {item.package.description}
                  </p>
                ) : null}
                <div className="mt-4">
                  <PackageEntitlementsForm
                    packageId={item.package.id}
                    entitlements={item.entitlements}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
