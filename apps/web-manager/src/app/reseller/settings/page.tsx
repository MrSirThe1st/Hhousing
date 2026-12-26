import Link from "next/link";
import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";
import OperatorProfilePanel from "../../../components/operator-profile-panel";
import { loadResellerConsoleAccess } from "../../../lib/reseller/console-access";
import { ResellerSettingsForms } from "./settings-forms";
import { ResellerPasswordForm } from "./password-form";

const TABS = [
  { id: "compte", label: "Mon compte" },
  { id: "securite", label: "Sécurité" },
  { id: "organisation", label: "Organisation" },
  { id: "administration", label: "Administration" },
  { id: "personnalisation", label: "Personnalisation" },
  { id: "inscription", label: "Inscription" },
  { id: "assistance", label: "Assistance" },
  { id: "notifications", label: "Notifications" }
] as const;

export default async function ResellerSettingsPage({
  searchParams
}: {
  searchParams: Promise<{ tab?: string }>;
}): Promise<React.ReactElement> {
  const access = await loadResellerConsoleAccess();
  if (!access.ok) {
    return <p className="text-sm text-slate-500">Accès partenaire requis.</p>;
  }
  const params = await searchParams;
  const tab = TABS.some((item) => item.id === params.tab) ? params.tab ?? "compte" : "compte";
  const repo = createBrandResellerRepositoryFromEnv(process.env);
  const canEditSettings = access.assignment.isPrincipal || access.assignment.permissions.settings;
  const [reseller, packages] = await Promise.all([
    canEditSettings ? repo.getResellerById(access.session.resellerId) : Promise.resolve(null),
    canEditSettings
      ? repo.listPackagesForReseller(access.session.resellerId)
      : Promise.resolve([])
  ]);
  if (canEditSettings && !reseller) {
    return <p className="text-sm text-slate-500">Revendeur introuvable.</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#010a19] dark:text-white">Paramètres</h1>
        <p className="mt-1 text-sm text-slate-500">
          Compte, organisation et configuration commerciale. Domaines, hébergement et maintenance restent sous le contrôle de la plateforme.
        </p>
      </div>
      <div className="hh-tabs flex flex-wrap gap-2">
        {TABS.map((item) => (
          <Link
            key={item.id}
            href={`/reseller/settings?tab=${item.id}`}
            aria-current={tab === item.id ? "page" : undefined}
            className={`rounded-full px-3 py-1.5 text-sm ${tab === item.id ? "bg-[#010a19] text-white" : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"}`}
          >
            {item.label}
          </Link>
        ))}
      </div>

      {tab === "compte" ? <OperatorProfilePanel role="reseller_admin" organization={null} /> : null}
      {tab === "securite" ? (
        <div className="space-y-4">
          <ResellerPasswordForm />
          <p className="text-sm text-slate-500">
            La récupération par e-mail reste disponible via <Link href="/forgot-password" className="underline">mot de passe oublié</Link>.
            Aucune authentification à deux facteurs n’est proposée dans cette version.
          </p>
        </div>
      ) : null}
      {tab === "administration" ? (
        <p className="text-sm">
          Gérez les administrateurs et leurs permissions depuis <Link href="/reseller/users" className="underline">Utilisateurs</Link>.
        </p>
      ) : null}
      {tab === "notifications" ? (
        <p className="text-sm text-slate-500">
          Les invitations clients sont envoyées par e-mail lorsque le canal est configuré. Aucune autre préférence de notification n’est disponible.
        </p>
      ) : null}
      {["organisation", "personnalisation", "inscription", "assistance"].includes(tab) ? (
        canEditSettings && reseller ? (
          <ResellerSettingsForms
            tab={tab as "organisation" | "personnalisation" | "inscription" | "assistance"}
            reseller={reseller}
            packages={packages.filter((pkg) => pkg.status === "active").map((pkg) => ({
              id: pkg.id,
              name: pkg.name,
              isDefault: pkg.isDefault
            }))}
          />
        ) : (
          <p className="text-sm text-slate-500">Permission paramètres requise pour modifier cette section.</p>
        )
      ) : null}
    </div>
  );
}
