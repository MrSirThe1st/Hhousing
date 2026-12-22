import UiIcon from "@/components/ui-icon";
import Link from "next/link";
import OwnerClientCreatePanel from "../../../../components/owner-client-create-panel";
import { Permission } from "@hhousing/api-contracts";
import { redirect } from "next/navigation";
import { requirePermission } from "../../../../api/organizations/permissions";
import { createTeamFunctionsRepo } from "../../../api/shared";
import { requireDashboardSectionAccess } from "../../../../lib/dashboard-access";

/**
 * Auth + client form only — do not preload owner lists on create routes.
 */
export default async function AddOwnerPage(): Promise<React.ReactElement> {
  const { session } = await requireDashboardSectionAccess("operations");
  const permissionResult = await requirePermission(
    session,
    Permission.MANAGE_PROPERTIES,
    createTeamFunctionsRepo()
  );
  if (!permissionResult.success) {
    redirect("/dashboard/clients");
  }

  return (
    <div className="workspace-page workspace-form space-y-6">
      <div>
        <Link href="/dashboard/clients" className="hh-btn hh-btn-ghost hh-btn-back">
          <UiIcon name="arrow-left" /> Retour aux owners
        </Link>
      </div>

      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#010a19]">Ajouter un owner</h1>
        <p className="text-sm text-slate-500">
          Créez une fiche propriétaire complète avant de rattacher ses biens au portefeuille géré.
        </p>
      </div>

      <OwnerClientCreatePanel organizationId={session.organizationId} />
    </div>
  );
}
