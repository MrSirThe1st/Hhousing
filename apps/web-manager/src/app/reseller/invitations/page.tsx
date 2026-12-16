import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";
import { getServerAuthSession } from "../../../lib/session";
import { CreateInvitationForm } from "./create-invitation-form";
import { InvitationList } from "./invitation-list";

export default async function ResellerInvitationsPage(): Promise<React.ReactElement> {
  const session = await getServerAuthSession();
  if (session?.role !== "reseller_admin") {
    return <p className="text-sm text-slate-500">Accès partenaire requis.</p>;
  }

  const repo = createBrandResellerRepositoryFromEnv(process.env);
  const [packages, invitations] = await Promise.all([
    repo.listPackagesForReseller(session.resellerId),
    repo.listResellerCustomerInvitations(session.resellerId)
  ]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-[#010a19] dark:text-white">Invitations</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Invitez un client à activer son organisation sur votre marque blanche (lien
          d&apos;activation 7 jours).
        </p>
      </div>

      <CreateInvitationForm
        packages={packages.map((pkg) => ({
          id: pkg.id,
          name: pkg.name,
          code: pkg.code
        }))}
      />

      <InvitationList invitations={invitations} />
    </div>
  );
}