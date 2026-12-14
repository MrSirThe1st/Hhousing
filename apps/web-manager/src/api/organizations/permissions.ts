/**
 * Permission authorization helper
 * Ensures user has required permission via their assigned functions
 */

import { type ApiResult, type AuthSession, Permission } from "@hhousing/api-contracts";
import type { TeamFunction } from "@hhousing/api-contracts";
import type { CoreModuleKey } from "@hhousing/domain";
import { isAccountOwner } from "../../lib/operator-context";
import type { MembershipAuthSession } from "@hhousing/api-contracts";
import {
  rejectIfModuleNotEntitled,
  type OrganizationModuleEntitlementDeps
} from "../entitlements/require-module-entitlement";

export interface TeamPermissionRepository {
  listMemberFunctions(memberId: string): Promise<TeamFunction[]>;
}

/**
 * Map RBAC permissions to commercial Core modules (entitlement deny-gate only).
 * Invoices/expenses/units reuse payment/property permissions (no separate Permission enum).
 * VIEW_ORG_BILLING / MANAGE_ORG_BILLING are Haraka SaaS subscription — intentionally unmapped.
 * MANAGE_TEAM / MANAGE_ORG are org admin — not Core commercial modules.
 */
const PERMISSION_MODULE_KEY: Partial<Record<Permission, CoreModuleKey>> = {
  [Permission.VIEW_PROPERTIES]: "portfolio",
  [Permission.MANAGE_PROPERTIES]: "portfolio",
  [Permission.CREATE_LEASE]: "leases",
  [Permission.EDIT_LEASE]: "leases",
  [Permission.VIEW_LEASE]: "leases",
  [Permission.MANAGE_TENANTS]: "occupants",
  [Permission.VIEW_TENANTS]: "occupants",
  [Permission.VIEW_PAYMENTS]: "billing",
  [Permission.RECORD_PAYMENT]: "billing",
  [Permission.EXPORT_PAYMENT_REPORTS]: "analytics_owner",
  [Permission.VIEW_INCOME_REPORTS]: "analytics_owner",
  [Permission.MANAGE_MAINTENANCE]: "maintenance",
  [Permission.ASSIGN_VENDORS]: "maintenance",
  [Permission.VIEW_MAINTENANCE]: "maintenance",
  [Permission.UPDATE_MAINTENANCE_STATUS]: "maintenance",
  [Permission.MESSAGE_TENANTS]: "tasks_comms",
  [Permission.VIEW_DOCUMENTS]: "documents",
  [Permission.UPLOAD_DOCUMENTS]: "documents",
  [Permission.VIEW_REPORTS]: "analytics_owner"
};

export interface RequirePermissionOptions {
  /** Override commercial entitlement deps (tests). null skips commercial check. */
  entitlementDeps?: OrganizationModuleEntitlementDeps | null;
  /** Override auto-mapped module; set null to skip entitlement for this call. */
  moduleKey?: CoreModuleKey | null;
}

function isMissingTeamFunctionsSchema(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  const maybeCode = (error as Error & { code?: string }).code;
  return maybeCode === "42P01";
}

function asMembershipSession(session: AuthSession): MembershipAuthSession | null {
  if (!session.organizationId) {
    return null;
  }
  return session as MembershipAuthSession;
}

/**
 * Verify user has required permission.
 * Pass writeOnly = false to skip the permission check (e.g. read operations where permission is not required).
 * By default (writeOnly = true) the permission is strictly enforced.
 *
 * NHO-55: Empty team-functions no longer grant write to non-owner property_managers.
 * Landlords and founding account owners retain full write when functions are empty (aligned with dashboard-access).
 *
 * NHO-14: When the permission maps to a Core module, commercial entitlements are
 * checked as an additional deny-gate. Entitlements never grant extra RBAC.
 */
export async function requirePermission(
  session: AuthSession,
  permission: Permission,
  teamFunctionsRepo: TeamPermissionRepository,
  writeOnly: boolean = true,
  options?: RequirePermissionOptions
): Promise<ApiResult<AuthSession>> {
  // Only operator roles are eligible.
  if (session.role !== "property_manager" && session.role !== "landlord") {
    return {
      success: false,
      code: "FORBIDDEN",
      error: "Role is not eligible for operator permissions"
    };
  }

  const moduleKey =
    options?.moduleKey === undefined
      ? PERMISSION_MODULE_KEY[permission]
      : options.moduleKey ?? undefined;

  if (moduleKey && session.organizationId) {
    const denied = await rejectIfModuleNotEntitled(
      session.organizationId,
      moduleKey,
      options?.entitlementDeps
    );
    if (denied) {
      return denied;
    }
  }

  // Read operations: always allow any authenticated operator (after entitlement).
  if (!writeOnly) {
    return { success: true, data: session };
  }

  const membership = session.memberships?.find(
    (item) => item.organizationId === session.organizationId
  );

  if (!membership) {
    return {
      success: false,
      code: "FORBIDDEN",
      error: "Organization membership required"
    };
  }

  let functions: TeamFunction[] = [];
  try {
    functions = await teamFunctionsRepo.listMemberFunctions(membership.id);
  } catch (error) {
    // Pilot waive (NHO55-G3): schema is present in production; fail-open only for missing relation.
    if (!isMissingTeamFunctionsSchema(error)) {
      throw error;
    }
    return { success: true, data: session };
  }

  if (functions.length === 0) {
    if (session.role === "landlord") {
      return { success: true, data: session };
    }

    const membershipSession = asMembershipSession(session);
    if (membershipSession && (await isAccountOwner(membershipSession))) {
      return { success: true, data: session };
    }

    return {
      success: false,
      code: "FORBIDDEN",
      error: "No team functions assigned"
    };
  }

  const hasPermission = functions.some((teamFunction) =>
    functionHasPermission(teamFunction.permissions, permission)
  );

  if (!hasPermission) {
    return {
      success: false,
      code: "FORBIDDEN",
      error: `Missing permission: ${permission}`
    };
  }

  return { success: true, data: session };
}

/**
 * Check if any function in a list has a specific permission
 */
export function functionHasPermission(
  permissions: string[],
  requiredPermission: Permission
): boolean {
  if (permissions.includes("*")) {
    return true;
  }

  return permissions.includes(requiredPermission);
}
