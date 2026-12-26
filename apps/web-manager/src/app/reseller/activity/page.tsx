import EmptyState from "@/components/empty-state";
import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";
import { loadResellerConsoleAccessAny } from "../../../lib/reseller/console-access";
import { resellerAuditLabel } from "../../../lib/reseller/labels";

export default async function ResellerActivityPage({
  searchParams
}: {
  searchParams: Promise<{ actionKey?: string }>;
}): Promise<React.ReactElement> {
  const access = await loadResellerConsoleAccessAny(["commercial", "reports", "admins"]);
  if (!access.ok) {
    return <p className="text-sm text-slate-500">Accès au journal requis.</p>;
  }
  const params = await searchParams;
  const repo = createBrandResellerRepositoryFromEnv(process.env);
  const rows = await repo.listResellerAuditLogs({
    resellerId: access.session.resellerId,
    actionKey: params.actionKey ?? null,
    limit: 100
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#010a19] dark:text-white">Journal d’activité</h1>
        <p className="mt-1 text-sm text-slate-500">
          Événements administratifs limités à votre périmètre. Les journaux d’un autre revendeur restent invisibles.
        </p>
      </div>
      <form method="get">
        <input
          name="actionKey"
          defaultValue={params.actionKey ?? ""}
          placeholder="Filtrer par action (ex. reseller.invitation)"
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0d1526]"
        />
      </form>
      <div className="hh-table-frame overflow-x-auto">
        <table className="hh-table">
          <thead>
            <tr>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Acteur</th>
              <th className="px-4 py-3">Entité</th>
              <th className="px-4 py-3">Date</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8">
                  <EmptyState title="Aucun événement" />
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3">
                    <p>{resellerAuditLabel(row.actionKey)}</p>
                    <p className="text-xs text-slate-400">{row.actionKey}</p>
                  </td>
                  <td className="px-4 py-3">{row.actorEmail ?? row.actorUserId}</td>
                  <td className="px-4 py-3">{row.entityType}{row.entityId ? ` · ${row.entityId}` : ""}</td>
                  <td className="px-4 py-3">{new Date(row.createdAtIso).toLocaleString("fr-FR")}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
