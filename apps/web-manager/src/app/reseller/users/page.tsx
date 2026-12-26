import EmptyState from "@/components/empty-state";
import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";
import { loadResellerConsoleAccess } from "../../../lib/reseller/console-access";
import { ResellerStaffPanel } from "./staff-panel";

export default async function ResellerUsersPage(): Promise<React.ReactElement> {
  const access = await loadResellerConsoleAccess();
  if (!access.ok) {
    return <p className="text-sm text-slate-500">Accès partenaire requis.</p>;
  }
  const repo = createBrandResellerRepositoryFromEnv(process.env);
  const canManage = access.assignment.isPrincipal || access.assignment.permissions.admins;
  const canViewCustomers =
    access.assignment.isPrincipal || access.assignment.permissions.commercial;
  const [admins, invitations, usage] = await Promise.all([
    canManage
      ? repo.listResellerAdmins(access.session.resellerId)
      : Promise.resolve([]),
    canManage
      ? repo.listResellerAdminInvitations(access.session.resellerId)
      : Promise.resolve([]),
    canViewCustomers
      ? repo.listResellerCommercialUsage(access.session.resellerId)
      : Promise.resolve({
          resellerId: access.session.resellerId,
          organizationCount: 0,
          propertyCount: 0,
          unitCount: 0,
          rows: []
        })
  ]);
  const customerAdmins = canViewCustomers
    ? await Promise.all(
        usage.rows.map(async (row) => {
          const detail = await repo.getResellerCustomerDetail(
            access.session.resellerId,
            row.organizationId
          );
          return {
            organizationId: row.organizationId,
            organizationName: row.organizationName,
            principalEmail: detail?.principalEmail ?? null
          };
        })
      )
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#010a19] dark:text-white">Utilisateurs</h1>
        <p className="mt-1 text-sm text-slate-500">
          Administrateurs partenaires et administrateurs de comptes clients. Les équipes internes des clients ne sont pas gérées ici.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Personnel d’administration</h2>
        {canManage ? (
          <ResellerStaffPanel
            admins={admins}
            invitations={invitations}
            actorUserId={access.session.userId}
            actorIsPrincipal={access.assignment.isPrincipal}
            actorPermissions={access.assignment.permissions}
          />
        ) : (
          <p className="text-sm text-slate-500">Permission administrateurs requise pour gérer le personnel.</p>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Administrateurs clients</h2>
        {canViewCustomers ? (
        <div className="hh-table-frame overflow-x-auto">
          <table className="hh-table">
            <thead>
              <tr>
                <th className="px-4 py-3">Organisation</th>
                <th className="px-4 py-3">Administrateur autorisé</th>
              </tr>
            </thead>
            <tbody>
              {customerAdmins.length === 0 ? (
                <tr>
                  <td colSpan={2} className="px-4 py-6">
                    <EmptyState title="Aucun administrateur client" />
                  </td>
                </tr>
              ) : (
                customerAdmins.map((row) => (
                  <tr key={row.organizationId}>
                    <td className="px-4 py-3">{row.organizationName}</td>
                    <td className="px-4 py-3">{row.principalEmail ?? "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        ) : (
          <p className="text-sm text-slate-500">Permission commerciale requise pour voir les administrateurs clients.</p>
        )}
      </section>
    </div>
  );
}
