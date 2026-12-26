import type { CoreModuleKey } from "@hhousing/domain";
import { CORE_MODULE_KEYS } from "@hhousing/domain";

/**
 * NHO-14 Core module → API route prefix / permission-tag coverage.
 *
 * Entitlements gate commercial module access for reseller-scoped orgs.
 * They never grant RBAC: org role + team-function permissions still apply.
 * Haraka-direct orgs (reseller_id null) are entitled to all Core modules.
 *
 * past_due → soft access (still entitled if module enabled).
 * suspended / cancelled / pending_activation → operator access denied.
 */
export interface CoreModuleCoverage {
  moduleKey: CoreModuleKey;
  /** Human label (FR) for partner packaging UI. */
  labelFr: string;
  /** Operator API path prefixes covered by this module. */
  apiRoutePrefixes: readonly string[];
  /** Dashboard path prefixes (informational; pages may soft-hide separately). */
  dashboardPathPrefixes: readonly string[];
  /** Permission / action tags commonly associated (RBAC still required). */
  permissionTags: readonly string[];
}

export const CORE_MODULE_COVERAGE: readonly CoreModuleCoverage[] = [
  {
    moduleKey: "portfolio",
    labelFr: "Portefeuille (biens / unités)",
    apiRoutePrefixes: ["/api/properties", "/api/units", "/api/imports"],
    dashboardPathPrefixes: ["/dashboard/properties", "/dashboard/units"],
    permissionTags: ["VIEW_PROPERTIES", "MANAGE_PROPERTIES", "VIEW_UNITS", "MANAGE_UNITS"]
  },
  {
    moduleKey: "occupants",
    labelFr: "Occupants (locataires)",
    apiRoutePrefixes: ["/api/tenants"],
    dashboardPathPrefixes: ["/dashboard/tenants"],
    permissionTags: ["VIEW_TENANTS", "MANAGE_TENANTS", "INVITE_TENANT"]
  },
  {
    moduleKey: "leases",
    labelFr: "Baux",
    apiRoutePrefixes: ["/api/leases", "/api/move-outs", "/api/applications"],
    dashboardPathPrefixes: ["/dashboard/leases", "/dashboard/move-outs"],
    permissionTags: ["VIEW_LEASES", "MANAGE_LEASES"]
  },
  {
    moduleKey: "billing",
    labelFr: "Facturation et encaissements",
    apiRoutePrefixes: [
      "/api/payments",
      "/api/invoices",
      "/api/receipts",
      "/api/expenses",
      "/api/exchange-rates"
    ],
    dashboardPathPrefixes: [
      "/dashboard/payments",
      "/dashboard/invoices",
      "/dashboard/receipts",
      "/dashboard/expenses",
      "/dashboard/revenues"
    ],
    permissionTags: ["VIEW_PAYMENTS", "RECORD_PAYMENT", "VIEW_INVOICES", "MANAGE_EXPENSES"]
  },
  {
    moduleKey: "maintenance",
    labelFr: "Maintenance",
    apiRoutePrefixes: ["/api/maintenance", "/api/prestataires"],
    dashboardPathPrefixes: ["/dashboard/maintenance", "/dashboard/prestataires"],
    permissionTags: ["VIEW_MAINTENANCE", "MANAGE_MAINTENANCE"]
  },
  {
    moduleKey: "documents",
    labelFr: "Documents",
    apiRoutePrefixes: ["/api/documents", "/api/exports"],
    dashboardPathPrefixes: ["/dashboard/documents"],
    permissionTags: ["VIEW_DOCUMENTS", "MANAGE_DOCUMENTS"]
  },
  {
    moduleKey: "tasks_comms",
    labelFr: "Tâches et communications",
    apiRoutePrefixes: [
      "/api/tasks",
      "/api/messages",
      "/api/calendar-events",
      "/api/emails",
      "/api/email-templates"
    ],
    dashboardPathPrefixes: [
      "/dashboard/tasks",
      "/dashboard/messages",
      "/dashboard/calendar"
    ],
    permissionTags: ["VIEW_TASKS", "MANAGE_TASKS", "VIEW_MESSAGES", "SEND_MESSAGES"]
  },
  {
    moduleKey: "analytics_owner",
    labelFr: "Rapports et portail propriétaire",
    apiRoutePrefixes: [
      "/api/reports",
      "/api/owner-clients",
      "/api/owners",
      "/api/owner-portal"
    ],
    dashboardPathPrefixes: [
      "/dashboard/reports",
      "/reports/finance/print",
      "/owner-portal/reports/print",
      "/dashboard/owners",
      "/dashboard/clients"
    ],
    permissionTags: ["VIEW_REPORTS", "MANAGE_OWNERS", "EXPORT_REPORTS"]
  }
] as const;

const COVERAGE_BY_MODULE = new Map(
  CORE_MODULE_COVERAGE.map((entry) => [entry.moduleKey, entry])
);

export function getCoreModuleCoverage(
  moduleKey: CoreModuleKey
): CoreModuleCoverage | undefined {
  return COVERAGE_BY_MODULE.get(moduleKey);
}

function resolveCoreModuleForPrefixes(
  pathname: string,
  prefixesOf: (entry: CoreModuleCoverage) => readonly string[]
): CoreModuleKey | null {
  let best: { moduleKey: CoreModuleKey; length: number } | null = null;

  for (const entry of CORE_MODULE_COVERAGE) {
    for (const prefix of prefixesOf(entry)) {
      if (
        (pathname === prefix || pathname.startsWith(`${prefix}/`))
        && (best === null || prefix.length > best.length)
      ) {
        best = { moduleKey: entry.moduleKey, length: prefix.length };
      }
    }
  }

  return best?.moduleKey ?? null;
}

/**
 * Resolve which Core module (if any) covers an API pathname.
 * Longest matching prefix wins.
 */
export function resolveCoreModuleForApiPath(
  pathname: string
): CoreModuleKey | null {
  return resolveCoreModuleForPrefixes(pathname, (entry) => entry.apiRoutePrefixes);
}

/**
 * Resolve which Core module (if any) covers a dashboard pathname (nav soft-hide).
 * Longest matching prefix wins. Unmapped paths (team, audit, SaaS billing) → null.
 */
export function resolveCoreModuleForDashboardPath(
  pathname: string
): CoreModuleKey | null {
  return resolveCoreModuleForPrefixes(pathname, (entry) => entry.dashboardPathPrefixes);
}

export function assertAllCoreModulesCovered(): boolean {
  return CORE_MODULE_KEYS.every((key) => COVERAGE_BY_MODULE.has(key));
}

/**
 * Nav soft-hide helper (client-safe — no data-access imports).
 * `enabledModules === null` means show all (Haraka-direct / unavailable).
 */
export function isDashboardNavHrefEntitled(
  href: string,
  enabledModules: ReadonlySet<CoreModuleKey> | null
): boolean {
  if (enabledModules === null) {
    return true;
  }
  const path = href.split("?")[0] ?? href;
  // Haraka SaaS subscription UI — never gated by Core commercial modules.
  if (path === "/dashboard/billing" || path.startsWith("/dashboard/billing/")) {
    return true;
  }
  const moduleKey = resolveCoreModuleForDashboardPath(path);
  if (moduleKey == null) {
    return true;
  }
  return enabledModules.has(moduleKey);
}
