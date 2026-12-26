import { StandardSelect } from "@/components/standard-select";
import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";
import { loadResellerConsoleAccess } from "../../../lib/reseller/console-access";
import { CreateInvitationForm } from "./create-invitation-form";
import { InvitationList } from "./invitation-list";

export default async function ResellerInvitationsPage({
  searchParams
}: {
  searchParams: Promise<{ search?: string; status?: string }>;
}): Promise<React.ReactElement> {
  const access = await loadResellerConsoleAccess("commercial");
  if (!access.ok) {
    return <p className="text-sm text-slate-500">Accès commercial requis.</p>;
  }
  const params = await searchParams;
  const repo = createBrandResellerRepositoryFromEnv(process.env);
  const [packages, invitations] = await Promise.all([
    repo.listPackagesForReseller(access.session.resellerId),
    repo.listResellerCustomerInvitations(access.session.resellerId)
  ]);
  const search = params.search?.trim().toLowerCase() ?? "";
  const status = params.status?.trim() ?? "";
  const filtered = invitations.filter((row) => {
    const matchesSearch =
      !search
      || row.organizationName.toLowerCase().includes(search)
      || row.contactEmail.toLowerCase().includes(search);
    const matchesStatus = !status || row.status === status;
    return matchesSearch && matchesStatus;
  });
  const packageNames = Object.fromEntries(packages.map((pkg) => [pkg.id, pkg.name]));
  const canMutate = access.assignment.isPrincipal || access.assignment.permissions.customers;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#010a19] dark:text-white">Invitations</h1>
        <p className="mt-1 text-sm text-slate-500">
          Création, suivi, renvoi et révocation des invitations clients.
        </p>
      </div>
      <form className="flex flex-col gap-3 sm:flex-row" method="get">
        <input type="search" name="search" defaultValue={params.search ?? ""} placeholder="Rechercher…" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0d1526]" />
        <StandardSelect name="status" defaultValue={status} className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0d1526]">
          <option value="">Tous les statuts</option>
          <option value="pending">En attente</option>
          <option value="accepted">Acceptée</option>
          <option value="expired">Expirée</option>
          <option value="revoked">Révoquée</option>
        </StandardSelect>
        <button type="submit" className="hh-btn hh-btn-primary hh-btn-admin">Filtrer</button>
      </form>
      {canMutate ? (
        <CreateInvitationForm
          packages={packages.filter((pkg) => pkg.status === "active").map((pkg) => ({
            id: pkg.id,
            name: pkg.name,
            code: pkg.code
          }))}
        />
      ) : null}
      <InvitationList invitations={filtered} packageNames={packageNames} canMutate={canMutate} />
    </div>
  );
}
