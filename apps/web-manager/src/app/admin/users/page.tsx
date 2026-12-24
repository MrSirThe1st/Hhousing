import { StandardSelect } from "@/components/standard-select";
import EmptyState from "@/components/empty-state";
import StatusBadge from "@/components/status-badge";
import UiIcon from "@/components/ui-icon";
import Link from "next/link";
import { createPlatformAdminRepositoryFromEnv } from "@hhousing/data-access";
import type { PlatformUserAccountStatus } from "@hhousing/data-access";

function statusLabel(status: PlatformUserAccountStatus): string {
  return status === "suspended" ? "Suspendu" : "Actif";
}

export default async function AdminUsersPage({
  searchParams
}: {
  searchParams: Promise<{ search?: string; status?: string }>;
}): Promise<React.ReactElement> {
  const params = await searchParams;
  const status =
    params.status === "active" || params.status === "suspended" ? params.status : null;

  const repo = createPlatformAdminRepositoryFromEnv(process.env);
  const users = await repo.listUsers({
    search: params.search ?? null,
    accountStatus: status,
    limit: 100
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-[#010a19] dark:text-white">Utilisateurs</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Tous les comptes connus (opérateurs, locataires, owners, admins)
        </p>
      </div>

      <form className="flex flex-col gap-3 sm:flex-row" method="get">
        <input
          type="search" aria-label="Rechercher par e-mail ou ID"
          name="search"
          defaultValue={params.search ?? ""}
          placeholder="Rechercher par e-mail ou ID…"
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0d1526] dark:text-white"
        />
        <StandardSelect
          name="status"
          defaultValue={status ?? ""}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0d1526] dark:text-white"
        >
          <option value="">Tous les statuts</option>
          <option value="active">Actifs</option>
          <option value="suspended">Suspendus</option>
        </StandardSelect>
        <button
          type="submit"
          className="hh-btn hh-btn-primary hh-btn-admin"
        >
          <UiIcon name="filter" /> Filtrer
        </button>
      </form>

      <div className="hh-table-frame overflow-x-auto">
        <table className="hh-table">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3">E-mail</th>
              <th className="px-4 py-3">Rôles</th>
              <th className="hh-number px-4 py-3">Organisations</th>
              <th className="px-4 py-3">Statut</th>
              <th className="px-4 py-3"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {users.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  {params.search || status ? <EmptyState kind="filtered" description="Modifiez la recherche ou le statut." /> : <EmptyState title="Aucun utilisateur" />}
                </td>
              </tr>
            ) : (
              users.map((user) => (
                <tr key={user.userId}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-[#010a19] dark:text-white">{user.email ?? "—"}</p>
                    <p className="text-xs text-slate-400">{user.userId}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {user.isPlatformAdmin ? "platform_admin" : null}
                    {user.isPlatformAdmin && user.membershipRoles.length > 0 ? ", " : null}
                    {user.membershipRoles.join(", ") || (user.isPlatformAdmin ? "" : "—")}
                  </td>
                  <td className="hh-number px-4 py-3 text-slate-600 dark:text-slate-300">{user.organizationCount}</td>
                  <td className="px-4 py-3">
                    <StatusBadge tone={user.accountStatus === "suspended" ? "negative" : user.accountStatus === "active" ? "positive" : "neutral"}>{statusLabel(user.accountStatus)}</StatusBadge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/admin/users/${user.userId}`}
                      className="hh-btn hh-btn-ghost hh-btn-sm hh-btn-muted"
                    >
                      <UiIcon name="eye" /> Détail
                    </Link>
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
