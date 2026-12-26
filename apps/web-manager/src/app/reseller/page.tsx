import Link from "next/link";
import EmptyState from "@/components/empty-state";
import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";
import { loadResellerConsoleAccess } from "../../lib/reseller/console-access";
import { resellerAuditLabel, subscriptionLabel } from "../../lib/reseller/labels";

export default async function ResellerDashboardPage(): Promise<React.ReactElement> {
  const access = await loadResellerConsoleAccess("commercial");
  if (!access.ok) {
    return <p className="text-sm text-slate-500">Accès commercial requis.</p>;
  }

  const repo = createBrandResellerRepositoryFromEnv(process.env);
  const [stats, activity] = await Promise.all([
    repo.getResellerDashboardStats(access.session.resellerId),
    repo.listResellerAuditLogs({ resellerId: access.session.resellerId, limit: 8 })
  ]);

  const cards = [
    { label: "Clients", value: stats.totalCustomers, href: "/reseller/clients" },
    { label: "Clients actifs", value: stats.activeCustomers, href: "/reseller/clients?status=active" },
    {
      label: "Activations en attente",
      value: stats.pendingActivations,
      href: "/reseller/clients?status=pending_activation"
    },
    {
      label: "Invitations en attente",
      value: stats.pendingInvitations,
      href: "/reseller/invitations?status=pending"
    },
    { label: "Biens sous abonnement", value: stats.propertyCount, href: "/reseller/reports" },
    { label: "Unités sous abonnement", value: stats.unitCount, href: "/reseller/reports" }
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#010a19] dark:text-white">Tableau de bord</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Statistiques commerciales du portefeuille. L’organisation interne d’exploitation est exclue.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => (
          <Link key={card.label} href={card.href} className="hh-card hh-kpi transition">
            <p className="text-sm text-slate-500 dark:text-slate-400">{card.label}</p>
            <p className="mt-2 text-3xl font-semibold text-[#010a19] dark:text-white">{card.value}</p>
          </Link>
        ))}
      </div>

      <section className="hh-card">
        <h2 className="text-lg font-semibold text-[#010a19] dark:text-white">Répartition des abonnements</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {Object.entries(stats.subscriptionBreakdown).map(([status, count]) => (
            <div key={status} className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-900/40">
              <p className="text-xs text-slate-500">{subscriptionLabel(status)}</p>
              <p className="text-xl font-semibold text-[#010a19] dark:text-white">{count}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="hh-card">
        <h2 className="text-lg font-semibold text-[#010a19] dark:text-white">Croissance clients</h2>
        {stats.customerGrowth.length === 0 ? (
          <EmptyState title="Aucune croissance enregistrée" />
        ) : (
          <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
            {stats.customerGrowth.map((row) => (
              <li key={row.month} className="flex justify-between">
                <span>{row.month}</span>
                <span className="hh-number">{row.count}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="hh-card">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-[#010a19] dark:text-white">Activité récente</h2>
          <Link href="/reseller/activity" className="text-sm text-slate-600 hover:underline dark:text-slate-300">
            Voir tout
          </Link>
        </div>
        {activity.length === 0 ? (
          <EmptyState title="Aucune activité récente" />
        ) : (
          <ul className="space-y-2 text-sm">
            {activity.map((row) => (
              <li key={row.id} className="flex flex-wrap justify-between gap-2 border-b border-slate-100 py-2 dark:border-slate-800">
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
