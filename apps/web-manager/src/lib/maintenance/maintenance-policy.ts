import {
  DEFAULT_MAINTENANCE_MESSAGE_FR,
  type EffectiveMaintenanceState
} from "@hhousing/domain";

export type MaintenancePathKind = "allow" | "page" | "api";

/** Paths that must remain reachable during maintenance (auth, admin, webhooks, cron). */
const ALWAYS_ALLOW_PREFIXES = [
  "/admin",
  "/api/admin",
  "/api/webhooks",
  "/api/internal",
  "/api/auth/reseller-invitations",
  "/api/auth/reseller-admin-invitations",
  "/auth",
  "/desktop/auth",
  "/maintenance",
  "/_next",
  "/favicon.ico",
  "/brand/",
  "/.well-known"
] as const;

const ALWAYS_ALLOW_EXACT = new Set([
  "/login",
  "/signup",
  "/account-type",
  "/onboarding",
  "/invite",
  "/tenant/activate",
  "/team-invite",
  "/activate",
  "/activate-reseller-admin",
  "/forgot-password",
  "/reset-password",
  "/tenant/reset-password",
  "/owner-portal/invite",
  "/api/auth/create-account",
  // Only token-authorized activation handlers, never the entire invitations namespace.
  "/api/mobile/invitations/validate",
  "/api/mobile/invitations/accept",
  "/api/mobile/auth/forgot-password",
  "/api/mobile/auth/login",
  "/api/mobile/auth/otp/request",
  "/api/mobile/auth/otp/verify",
  "/api/mobile/auth/change-password"
]);

export function classifyMaintenancePath(pathname: string): MaintenancePathKind {
  const path = pathname.split("?")[0] || pathname;

  if (ALWAYS_ALLOW_EXACT.has(path)) {
    return "allow";
  }

  for (const prefix of ALWAYS_ALLOW_PREFIXES) {
    if (path === prefix || path.startsWith(`${prefix}/`)) {
      return "allow";
    }
  }

  // Mobile auth subpaths not listed exactly
  if (path.startsWith("/api/mobile/auth/")) {
    return "allow";
  }

  if (path.startsWith("/api/")) {
    return "api";
  }

  return "page";
}

export function resolveEffectiveMaintenance(input: {
  globalEnabled: boolean;
  globalMessageFr: string | null;
  brandEnabled: boolean;
  brandMessageFr: string | null;
  brandId: string | null;
  brandDisplayName: string | null;
  brandPrimaryColor: string | null;
  brandLogoUrl: string | null;
  brandSupportEmail: string | null;
}): EffectiveMaintenanceState {
  const globalOn = input.globalEnabled === true;
  const brandOn = input.brandEnabled === true;
  const active = globalOn || brandOn;

  let scope: EffectiveMaintenanceState["scope"] = "none";
  if (globalOn && brandOn) {
    scope = "global_and_brand";
  } else if (globalOn) {
    scope = "global";
  } else if (brandOn) {
    scope = "brand";
  }

  const messageFr =
    (brandOn ? input.brandMessageFr?.trim() : null)
    || (globalOn ? input.globalMessageFr?.trim() : null)
    || DEFAULT_MAINTENANCE_MESSAGE_FR;

  return {
    active,
    scope,
    messageFr,
    brandId: input.brandId,
    brandDisplayName: input.brandDisplayName,
    brandPrimaryColor: input.brandPrimaryColor,
    brandLogoUrl: input.brandLogoUrl,
    brandSupportEmail: input.brandSupportEmail
  };
}

export function maintenanceJsonBody(messageFr: string): {
  success: false;
  code: "SERVICE_UNAVAILABLE";
  error: string;
} {
  return {
    success: false,
    code: "SERVICE_UNAVAILABLE",
    error: messageFr
  };
}

/**
 * Maintenance gate bypass only — does not grant platform_admin or any RBAC elevation.
 * Callers must still enforce brand / org / reseller isolation after this returns true.
 */
export function shouldBypassMaintenanceGate(input: {
  isPlatformAdmin: boolean;
  isMaintenanceBypassUser: boolean;
}): boolean {
  return input.isPlatformAdmin === true || input.isMaintenanceBypassUser === true;
}
