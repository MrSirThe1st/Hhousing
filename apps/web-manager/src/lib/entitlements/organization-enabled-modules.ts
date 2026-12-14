import { CORE_MODULE_KEYS, type CoreModuleKey } from "@hhousing/domain";
import {
  assertOrganizationModuleEntitled,
  type OrganizationModuleEntitlementDeps
} from "./assert-organization-module-entitled";

// Re-export client-safe nav helper from coverage (avoid data-access in client bundles).
export { isDashboardNavHrefEntitled } from "./core-module-coverage";

/**
 * Resolve enabled Core modules for nav soft-hide (server-only).
 * Returns null when all modules should remain visible (Haraka-direct, schema
 * unavailable, or deps unavailable). Never grants RBAC.
 */
export async function resolveEnabledCoreModules(
  organizationId: string,
  deps: OrganizationModuleEntitlementDeps | null
): Promise<ReadonlySet<CoreModuleKey> | null> {
  if (deps === null) {
    return null;
  }

  const enabled = new Set<CoreModuleKey>();
  for (const moduleKey of CORE_MODULE_KEYS) {
    const result = await assertOrganizationModuleEntitled(
      organizationId,
      moduleKey,
      deps
    );
    if (result.success) {
      enabled.add(moduleKey);
    } else if (result.code === "NOT_FOUND") {
      return null;
    }
  }

  // Haraka-direct path: assert returns success for every module → full set.
  if (enabled.size === CORE_MODULE_KEYS.length) {
    return null;
  }

  return enabled;
}
