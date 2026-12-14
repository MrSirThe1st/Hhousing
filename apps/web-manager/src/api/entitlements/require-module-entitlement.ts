import type { ApiResult, AuthSession } from "@hhousing/api-contracts";
import {
  createBrandResellerRepositoryFromEnv,
  isBrandSchemaUnavailable
} from "@hhousing/data-access";
import type { CoreModuleKey } from "@hhousing/domain";
import {
  assertOrganizationModuleEntitled,
  createEntitlementDepsFromBrandRepo,
  type OrganizationModuleEntitlementDeps
} from "../../lib/entitlements/assert-organization-module-entitled";
import { resolveCoreModuleForApiPath } from "../../lib/entitlements/core-module-coverage";
import { resolveEnabledCoreModules } from "../../lib/entitlements/organization-enabled-modules";
import { mapErrorCodeToHttpStatus } from "../shared";

export type { OrganizationModuleEntitlementDeps };

function tryCreateDefaultEntitlementDeps(): OrganizationModuleEntitlementDeps | null {
  try {
    const brandRepo = createBrandResellerRepositoryFromEnv(process.env);
    return createEntitlementDepsFromBrandRepo(brandRepo);
  } catch (error) {
    if (isBrandSchemaUnavailable(error)) {
      return null;
    }
    // Missing DATABASE_URL / pool in unit tests → skip commercial gate.
    const message = error instanceof Error ? error.message : String(error);
    if (/database|DATABASE_URL|connection/i.test(message)) {
      return null;
    }
    throw error;
  }
}

type ApiDenial = Extract<ApiResult<never>, { success: false }>;

/**
 * Deny when the org's commercial package disables the module (or subscription
 * blocks operator access). Returns null when allowed.
 * Does not replace requireOperatorSession / requirePermission.
 */
export async function rejectIfModuleNotEntitled(
  organizationId: string,
  moduleKey: CoreModuleKey,
  deps?: OrganizationModuleEntitlementDeps | null
): Promise<ApiDenial | null> {
  const resolved = deps === undefined ? tryCreateDefaultEntitlementDeps() : deps;
  if (resolved === null) {
    return null;
  }

  const result = await assertOrganizationModuleEntitled(
    organizationId,
    moduleKey,
    resolved
  );
  if (result.success) {
    return null;
  }
  return result;
}

/**
 * Gate an authenticated operator session for a Core module.
 * Call after requireOperatorSession (and ideally before/alongside RBAC).
 */
export async function requireSessionModuleEntitlement(
  session: AuthSession & { organizationId: string },
  moduleKey: CoreModuleKey,
  deps?: OrganizationModuleEntitlementDeps | null
): Promise<ApiResult<true>> {
  const denied = await rejectIfModuleNotEntitled(
    session.organizationId,
    moduleKey,
    deps
  );
  if (denied) {
    return denied;
  }
  return { success: true, data: true };
}

/**
 * Resolve module from API pathname and enforce entitlement when mapped.
 * Unmapped paths are allowed (auth/RBAC still apply).
 * Do not use for `/api/billing/*` (Haraka SaaS subscription — not Core commercial).
 */
export async function rejectIfApiPathModuleNotEntitled(
  organizationId: string,
  pathname: string,
  deps?: OrganizationModuleEntitlementDeps | null
): Promise<ApiDenial | null> {
  const moduleKey = resolveCoreModuleForApiPath(pathname);
  if (moduleKey == null) {
    return null;
  }
  return rejectIfModuleNotEntitled(organizationId, moduleKey, deps);
}

export function entitlementDenialResponse(
  denied: ApiDenial
): { status: number; body: ApiDenial } {
  return {
    status: mapErrorCodeToHttpStatus(denied.code),
    body: denied
  };
}

/** Standard Next route denial JSON after requireOperatorSession. */
export function entitlementDeniedJsonResponse(denied: ApiDenial): Response {
  const { status, body } = entitlementDenialResponse(denied);
  return Response.json(body, { status });
}

/**
 * Enabled Core modules for dashboard nav soft-hide.
 * null → show all (Haraka-direct, unavailable schema/deps, or fully entitled).
 */
export async function getEnabledCoreModulesForOrganization(
  organizationId: string,
  deps?: OrganizationModuleEntitlementDeps | null
): Promise<ReadonlySet<CoreModuleKey> | null> {
  const resolved = deps === undefined ? tryCreateDefaultEntitlementDeps() : deps;
  return resolveEnabledCoreModules(organizationId, resolved);
}
