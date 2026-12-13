/**
 * Permission authorization helper
 * Ensures user has required permission via their assigned functions
 */

import { type ApiResult, type AuthSession, Permission } from "@hhousing/api-contracts";
import type { TeamFunction } from "@hhousing/api-contracts";
import { isAccountOwner } from "../../lib/operator-context";
import type { MembershipAuthSession } from "@hhousing/api-contracts";

export interface TeamPermissionRepository {
  listMemberFunctions(memberId: string): Promise<TeamFunction[]>;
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
 */
export async function requirePermission(
  session: AuthSession,
  permission: Permission,
  teamFunctionsRepo: TeamPermissionRepository,
  writeOnly: boolean = true
): Promise<ApiResult<AuthSession>> {
  // Only operator roles are eligible.
  if (session.role !== "property_manager" && session.role !== "landlord") {
    return {
      success: false,
      code: "FORBIDDEN",
      error: "Role is not eligible for operator permissions"
    };
  }

  // Read operations: always allow any authenticated operator.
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
