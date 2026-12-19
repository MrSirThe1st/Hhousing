import { Permission } from "@hhousing/api-contracts";
import { redirect } from "next/navigation";
import { requirePermission } from "../api/organizations/permissions";
import { rejectIfModuleNotEntitled } from "../api/entitlements/require-module-entitlement";
import { createTeamFunctionsRepo } from "../app/api/shared";
import { requireDashboardSectionAccess } from "./dashboard-access";

export async function requireFinanceReportPageAccess(): Promise<{
  session: Awaited<ReturnType<typeof requireDashboardSectionAccess>>["session"];
}> {
  const { session } = await requireDashboardSectionAccess("finances");
  const entitlementDenied = await rejectIfModuleNotEntitled(
    session.organizationId,
    "analytics_owner"
  );
  if (entitlementDenied) {
    redirect("/dashboard");
  }

  const permissionResult = await requirePermission(
    session,
    Permission.VIEW_PAYMENTS,
    createTeamFunctionsRepo(),
    true,
    { moduleKey: "analytics_owner" }
  );
  if (!permissionResult.success) {
    redirect("/dashboard");
  }

  return { session };
}
