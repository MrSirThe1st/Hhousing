import { cache } from "react";
import { Permission, type AuthSession, type MembershipAuthSession } from "@hhousing/api-contracts";
import { createTeamFunctionsRepositoryFromEnv } from "@hhousing/data-access";
import { redirect } from "next/navigation";
import { isAccountOwner } from "./operator-context";
import { getServerAuthSession } from "./session";

export type DashboardSection =
  | "dashboard"
  | "operations"
  | "finances"
  | "services"
  | "organization"
  | "audit"
  | "billing";

export interface DashboardAccess {
  dashboard: boolean;
  operations: boolean;
  finances: boolean;
  services: boolean;
  organization: boolean;
  audit: boolean;
  billing: boolean;
  manageOrganization: boolean;
  isFoundingManager: boolean;
  operationsWritable: boolean;
  financesWritable: boolean;
  servicesWritable: boolean;
  billingWritable: boolean;
}

function hasPermission(permissions: string[], permission: Permission): boolean {
  return permissions.includes("*") || permissions.includes(permission);
}

function getEmptyAccess(): DashboardAccess {
  return {
    dashboard: false,
    operations: false,
    finances: false,
    services: false,
    organization: false,
    audit: false,
    billing: false,
    manageOrganization: false,
    isFoundingManager: false,
    operationsWritable: false,
    financesWritable: false,
    servicesWritable: false,
    billingWritable: false
  };
}

function getFullOperatorAccess(isAccountOwner: boolean): DashboardAccess {
  return {
    dashboard: true,
    operations: true,
    finances: true,
    services: true,
    organization: true,
    audit: isAccountOwner,
    billing: true,
    manageOrganization: isAccountOwner,
    isFoundingManager: isAccountOwner,
    operationsWritable: true,
    financesWritable: true,
    servicesWritable: true,
    billingWritable: true
  };
}

function getAccessFromPermissions(permissions: string[], isAccountOwner: boolean): DashboardAccess {
  const isOperator = permissions.length > 0;
  const manageOrganization =
    isAccountOwner || hasPermission(permissions, Permission.MANAGE_ORG) || hasPermission(permissions, Permission.MANAGE_TEAM);

  const operations =
    isAccountOwner ||
    hasPermission(permissions, Permission.VIEW_PROPERTIES) ||
    hasPermission(permissions, Permission.MANAGE_PROPERTIES) ||
    hasPermission(permissions, Permission.VIEW_TENANTS) ||
    hasPermission(permissions, Permission.MANAGE_TENANTS) ||
    hasPermission(permissions, Permission.VIEW_LEASE) ||
    hasPermission(permissions, Permission.CREATE_LEASE) ||
    hasPermission(permissions, Permission.EDIT_LEASE);

  const operationsWritable =
    isAccountOwner ||
    hasPermission(permissions, Permission.MANAGE_PROPERTIES) ||
    hasPermission(permissions, Permission.MANAGE_TENANTS) ||
    hasPermission(permissions, Permission.CREATE_LEASE) ||
    hasPermission(permissions, Permission.EDIT_LEASE);

  const finances =
    isAccountOwner ||
    hasPermission(permissions, Permission.VIEW_PAYMENTS);

  const financesWritable =
    isAccountOwner ||
    hasPermission(permissions, Permission.RECORD_PAYMENT);

  const services =
    isAccountOwner ||
    hasPermission(permissions, Permission.VIEW_MAINTENANCE) ||
    hasPermission(permissions, Permission.MANAGE_MAINTENANCE) ||
    hasPermission(permissions, Permission.UPDATE_MAINTENANCE_STATUS) ||
    hasPermission(permissions, Permission.VIEW_DOCUMENTS) ||
    hasPermission(permissions, Permission.UPLOAD_DOCUMENTS) ||
    hasPermission(permissions, Permission.MESSAGE_TENANTS) ||
    hasPermission(permissions, Permission.ASSIGN_VENDORS);

  const servicesWritable =
    isAccountOwner ||
    hasPermission(permissions, Permission.MANAGE_MAINTENANCE) ||
    hasPermission(permissions, Permission.UPDATE_MAINTENANCE_STATUS) ||
    hasPermission(permissions, Permission.UPLOAD_DOCUMENTS) ||
    hasPermission(permissions, Permission.ASSIGN_VENDORS);

  const billingWritable =
    isAccountOwner || hasPermission(permissions, Permission.MANAGE_ORG_BILLING);

  const billing =
    isAccountOwner ||
    billingWritable ||
    hasPermission(permissions, Permission.VIEW_ORG_BILLING);

  return {
    dashboard: isOperator,
    operations,
    finances,
    services,
    organization: manageOrganization,
    audit: isAccountOwner,
    billing,
    manageOrganization,
    isFoundingManager: isAccountOwner,
    operationsWritable,
    financesWritable,
    servicesWritable,
    billingWritable
  };
}

/**
 * Request-memoized access resolution. Same session object from getServerAuthSession()
 * within one RSC request will not re-query memberships/functions.
 */
export const resolveDashboardAccess = cache(async function resolveDashboardAccess(
  session: MembershipAuthSession
): Promise<DashboardAccess> {
  if (session.role === "tenant") {
    return getEmptyAccess();
  }

  const isPrincipal = await isAccountOwner(session);

  if (session.role !== "operator") {
    return getEmptyAccess();
  }

  const currentMembership = session.memberships.find((item) => item.organizationId === session.organizationId);
  if (!currentMembership) {
    return isPrincipal ? getFullOperatorAccess(true) : getEmptyAccess();
  }

  const teamFunctionsRepository = createTeamFunctionsRepositoryFromEnv(process.env);
  let functions = [] as Awaited<ReturnType<typeof teamFunctionsRepository.listMemberFunctions>>;
  try {
    functions = await teamFunctionsRepository.listMemberFunctions(currentMembership.id);
  } catch (error) {
    const maybeCode = error instanceof Error ? (error as Error & { code?: string }).code : undefined;
    if (maybeCode !== "42P01") {
      throw error;
    }
    return getEmptyAccess();
  }

  if (functions.length === 0) {
    return isPrincipal ? getFullOperatorAccess(true) : getEmptyAccess();
  }

  const mergedPermissions = functions.flatMap((teamFunction) => teamFunction.permissions);
  return getAccessFromPermissions(mergedPermissions, isPrincipal);
});

export async function requireDashboardSectionAccess(section: DashboardSection): Promise<{
  session: MembershipAuthSession;
  access: DashboardAccess;
}> {
  const { requireOperatorSession } = await import("../api/shared");
  const accessResult = requireOperatorSession(await getServerAuthSession());
  if (!accessResult.success) {
    if (accessResult.code === "UNAUTHORIZED") {
      redirect("/login");
    }
    redirect("/account-type");
  }

  const session = accessResult.data;
  const access = await resolveDashboardAccess(session);
  if (!access[section]) {
    redirect("/dashboard");
  }

  return { session, access };
}

export type { AuthSession };
