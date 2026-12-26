import Link from "next/link";
import EmptyState from "@/components/empty-state";
import StatusBadge from "@/components/status-badge";
import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";
import { loadResellerConsoleAccess } from "../../../../lib/reseller/console-access";
import { resellerAuditLabel, subscriptionLabel, subscriptionTone } from "../../../../lib/reseller/labels";
import { ResellerCustomerSubscriptionControls } from "../../customer-subscription-controls";
import { ResellerCustomerPackageForm } from "./package-form";

export default async function ResellerClientDetailPage({
  params
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const access = await loadResellerConsoleAccess("commercial");
  if (!access.ok) {
    return <p className="text-sm text-slate-500">Accès commercial requis.</p>;
  }
  const { id } = await params;
  const repo = createBrandResellerRepositoryFromEnv(process.env);
  const [detail, packages, activity] = await Promise.all([
    repo.getResellerCustomerDetail(access.session.resellerId, id),
    repo.listPackagesForReseller(access.session.resellerId),
    repo.listResellerAuditLogs({ resellerId: access.session.resellerId, limit: 50 })
  ]);

  if (!detail) {
    return <EmptyState kind="unavailable" title="Client introuvable" />;
  }

  const history = activity.filter(
    (row) =>
      row.entityId === id
      || row.metadata.organizationId === id
  );
  const canMutate = access.assignment.isPrincipal || access.assignment.permissions.customers;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/reseller/clients" className="text-sm text-slate-500 hover:underline">
          Retour aux clients
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-[#010a19] dark:text-white">
          {detail.organization.name}
        </h1>
        <p className="mt-1 text-sm text-slate-500">Fiche commerciale. Aucun dossier opérationnel n’est exposé.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="hh-card hh-kpi">
          <p className="text-xs uppercase text-slate-500">Abonnement</p>
          <div className="mt-2">
            <StatusBadge tone={subscriptionTone(detail.subscriptionStatus)}>
              {subscriptionLabel(detail.subscriptionStatus)}
            </StatusBadge>
          </div>
        </div>
        <div className="hh-card hh-kpi">
          <p className="text-xs uppercase text-slate-500">Offre</p>
          <p className="mt-2 font-semibold">{detail.packageName}</p>
        </div>
        <div className="hh-card hh-kpi">
          <p className="text-xs uppercase text-slate-500">Biens</p>
          <p className="mt-2 text-2xl font-semibold">{detail.propertyCount}</p>
        </div>
        <div className="hh-card hh-kpi">
          <p className="text-xs uppercase text-slate-500">Unités</p>
          <p className="mt-2 text-2xl font-semibold">{detail.unitCount}</p>
        </div>
      </div>

      <section className="hh-card space-y-2 text-sm">
        <h2 className="text-lg font-semibold">Identité et contacts</h2>
        <p>Adresse : {detail.organization.address || "—"}</p>
        <p>Ville : {detail.organization.city || "—"}</p>
        <p>Pays : {detail.organization.country || "—"}</p>
        <p>Contact commercial : {detail.commercialContactName || "—"} · {detail.commercialContactEmail || "—"}</p>
        <p>Administrateur autorisé : {detail.principalEmail || "—"}</p>
        <p>Inscription : {new Date(detail.registeredAtIso).toLocaleString("fr-FR")}</p>
        <p>Activation : {detail.activatedAtIso ? new Date(detail.activatedAtIso).toLocaleString("fr-FR") : "—"}</p>
        <p>Début d’abonnement : {detail.subscriptionStartsAtIso ? new Date(detail.subscriptionStartsAtIso).toLocaleString("fr-FR") : "—"}</p>
      </section>

      {canMutate ? (
        <section className="hh-card space-y-4">
          <h2 className="text-lg font-semibold">Actions commerciales</h2>
          <ResellerCustomerPackageForm
            organizationId={detail.organization.id}
            currentPackageId={detail.packageId}
            packages={packages.filter((pkg) => pkg.status === "active").map((pkg) => ({
              id: pkg.id,
              name: pkg.name
            }))}
          />
          <ResellerCustomerSubscriptionControls
            organizationId={detail.organization.id}
            currentStatus={detail.subscriptionStatus}
          />
        </section>
      ) : null}

      <section className="hh-card">
        <h2 className="text-lg font-semibold">Historique commercial</h2>
        {history.length === 0 ? (
          <EmptyState title="Aucun événement commercial" />
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            {history.map((row) => (
              <li key={row.id} className="flex justify-between gap-3">
                <span>{resellerAuditLabel(row.actionKey)} · {row.actorEmail ?? row.actorUserId}</span>
                <span className="text-slate-500">{new Date(row.createdAtIso).toLocaleString("fr-FR")}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
