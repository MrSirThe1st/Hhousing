import { Permission } from "@hhousing/api-contracts";
import { redirect } from "next/navigation";
import { requirePermission } from "../api/organizations/permissions";
import { createTeamFunctionsRepo } from "../app/api/shared";
import {
  requireDashboardSectionAccess,
  type DashboardAccess
} from "./dashboard-access";
import type { MembershipAuthSession } from "@hhousing/api-contracts";

export async function requireFinancePageAccess(): Promise<{
  session: MembershipAuthSession;
  access: DashboardAccess;
}> {
  const { session, access } = await requireDashboardSectionAccess("finances");
  const permissionResult = await requirePermission(
    session,
    Permission.VIEW_PAYMENTS,
    createTeamFunctionsRepo(),
    true,
    { moduleKey: "billing" }
  );
  if (!permissionResult.success) {
    redirect("/dashboard");
  }

  return { session, access };
}
