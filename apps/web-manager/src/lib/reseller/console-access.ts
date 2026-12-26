import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";
import {
  resellerAdminHasPermission,
  type ResellerAdminAssignment,
  type ResellerAdminPermission
} from "@hhousing/domain";
import { getServerAuthSession } from "../session";
import type { ResellerAdminAuthSession } from "@hhousing/api-contracts";

export async function loadResellerConsoleAccess(
  permission?: ResellerAdminPermission
): Promise<
  | { ok: true; session: ResellerAdminAuthSession; assignment: ResellerAdminAssignment }
  | { ok: false; reason: "unauthenticated" | "forbidden" }
> {
  const session = await getServerAuthSession();
  if (!session) {
    return { ok: false, reason: "unauthenticated" };
  }
  if (session.role !== "reseller_admin") {
    return { ok: false, reason: "forbidden" };
  }
  const repo = createBrandResellerRepositoryFromEnv(process.env);
  const assignment = await repo.getResellerAdminAssignment(session.userId, session.resellerId);
  if (!assignment || assignment.status !== "active") {
    return { ok: false, reason: "forbidden" };
  }
  if (
    permission
    && !resellerAdminHasPermission({
      isPrincipal: assignment.isPrincipal,
      permissions: assignment.permissions,
      permission
    })
  ) {
    return { ok: false, reason: "forbidden" };
  }
  return { ok: true, session, assignment };
}

export async function loadResellerConsoleAccessAny(
  permissions: readonly ResellerAdminPermission[]
): Promise<
  | { ok: true; session: ResellerAdminAuthSession; assignment: ResellerAdminAssignment }
  | { ok: false; reason: "unauthenticated" | "forbidden" }
> {
  const access = await loadResellerConsoleAccess();
  if (!access.ok) {
    return access;
  }
  const allowed = permissions.some((permission) =>
    resellerAdminHasPermission({
      isPrincipal: access.assignment.isPrincipal,
      permissions: access.assignment.permissions,
      permission
    })
  );
  if (!allowed) {
    return { ok: false, reason: "forbidden" };
  }
  return access;
}
