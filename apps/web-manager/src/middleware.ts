// DEBUG: Add logging for production routing issues
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { applyMobileCorsHeaders } from "./lib/mobile-cors";
import { readDesktopAuthState } from "./lib/desktop-auth/cookie";
import {
  classifyMaintenancePath,
  maintenanceJsonBody,
  readHostnameFromRequest,
  resolveRequestMaintenanceState,
  shouldBypassMaintenanceGate
} from "./lib/maintenance/read-maintenance-edge";
import type { WorkspaceMode } from "./lib/auth/workspace-mode";

export async function middleware(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  // Mobile tenant API is called from Expo (native + web). Browsers need CORS.
  if (pathname.startsWith("/api/mobile") && request.method === "OPTIONS") {
    const preflight = new NextResponse(null, { status: 204 });
    applyMobileCorsHeaders(preflight.headers, request);
    return preflight;
  }

  let response = NextResponse.next({ request });
  const debugLogs: string[] = [];

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        }
      }
    }
  );

  const {
    data: { user }
  } = await supabase.auth.getUser();

  debugLogs.push(`[middleware] path=${pathname} user_id=${user?.id ?? "none"}`);

  function readWorkspaceModeFromRequest(): WorkspaceMode {
    const value = request.cookies.get("hh_workspace_mode")?.value?.trim();
    return value === "operator" ? "operator" : "reseller";
  }

  // Fast existence checks avoid expensive exact-count scans on hot auth paths.
  async function hasMembership(userId: string): Promise<boolean> {
    try {
      const { data } = await supabase
        .from("organization_memberships")
        .select("id")
        .eq("user_id", userId)
        .limit(1);
      return (data?.length ?? 0) > 0;
    } catch {
      return false;
    }
  }

  async function hasOwnerPortalAccess(userId: string): Promise<boolean> {
    try {
      const { data } = await supabase
        .from("owner_portal_accesses")
        .select("id")
        .eq("user_id", userId)
        .eq("status", "active")
        .limit(1);
      return (data?.length ?? 0) > 0;
    } catch {
      return false;
    }
  }

  async function hasPlatformAdmin(
    userId: string,
    client: typeof supabase = supabase
  ): Promise<boolean> {
    try {
      const { data } = await client
        .from("platform_admins")
        .select("user_id")
        .eq("user_id", userId)
        .eq("status", "active")
        .limit(1);
      return (data?.length ?? 0) > 0;
    } catch {
      return false;
    }
  }

  async function hasResellerAdmin(userId: string): Promise<boolean> {
    try {
      const { data } = await supabase
        .from("reseller_admins")
        .select("user_id")
        .eq("user_id", userId)
        .eq("status", "active")
        .limit(1);
      return (data?.length ?? 0) > 0;
    } catch {
      return false;
    }
  }

  async function hasMaintenanceBypass(
    userId: string,
    client: typeof supabase = supabase
  ): Promise<boolean> {
    try {
      const { data } = await client
        .from("maintenance_bypass_users")
        .select("user_id")
        .eq("user_id", userId)
        .limit(1);
      return (data?.length ?? 0) > 0;
    } catch {
      return false;
    }
  }

  // Maintenance gate (global + brand). Platform admins and explicit bypass users
  // skip the gate only — RBAC / brand / org / reseller isolation are unchanged.
  // Auth /admin /webhooks /internal remain reachable so admins are never locked out.
  const pathKind = classifyMaintenancePath(pathname);
  if (pathKind !== "allow") {
    // Mobile clients authenticate with a Bearer token. Cookie sessions stay the
    // source of identity for pages. A validated Bearer user may pass the
    // maintenance gate only; route handlers still enforce tenant authorization.
    const bearerIdentity = user === null && pathname.startsWith("/api/mobile")
      ? await readValidatedBearerIdentity(request)
      : null;
    const maintenanceUser = user ?? bearerIdentity?.user ?? null;
    const identityClient = bearerIdentity?.client ?? supabase;
    const isPlatformAdmin = maintenanceUser !== null
      ? await hasPlatformAdmin(maintenanceUser.id, identityClient)
      : false;
    const isMaintenanceBypassUser =
      maintenanceUser !== null && !isPlatformAdmin
        ? await hasMaintenanceBypass(maintenanceUser.id, identityClient)
        : false;
    if (!shouldBypassMaintenanceGate({ isPlatformAdmin, isMaintenanceBypassUser })) {
      const hostname = readHostnameFromRequest(request);
      const maintenance = await resolveRequestMaintenanceState(supabase, hostname);
      if (maintenance.active) {
        debugLogs.push(
          `[middleware] maintenance active scope=${maintenance.scope} kind=${pathKind}`
        );
        logDebug(debugLogs);
        if (pathKind === "api") {
          const unavailable = NextResponse.json(maintenanceJsonBody(maintenance.messageFr), {
            status: 503,
            headers: { "Retry-After": "600" }
          });
          if (pathname.startsWith("/api/mobile")) {
            applyMobileCorsHeaders(unavailable.headers, request);
          }
          return unavailable;
        }
        // Serve branded maintenance chrome while keeping callers on the original URL.
        // APIs use HTTP 503 above; HTML uses rewrite (Next does not attach 503 to rewrites).
        const maintenanceUrl = new URL("/maintenance", request.url);
        const requestHeaders = new Headers(request.headers);
        requestHeaders.set("x-hh-maintenance-page", "1");
        const rewritten = NextResponse.rewrite(maintenanceUrl, {
          request: { headers: requestHeaders }
        });
        rewritten.headers.set("Retry-After", "600");
        rewritten.headers.set("Cache-Control", "no-store");
        return rewritten;
      }
    }
  }

  // Mobile APIs: CORS + continue (maintenance already applied above).
  if (pathname.startsWith("/api/mobile")) {
    const mobileResponse = NextResponse.next({ request });
    applyMobileCorsHeaders(mobileResponse.headers, request);
    return mobileResponse;
  }

  // Non-mobile APIs matched only for maintenance; pass through afterward.
  if (pathname.startsWith("/api/")) {
    return NextResponse.next({ request });
  }

  if (
    user !== null &&
    readDesktopAuthState(request) &&
    !pathname.startsWith("/desktop/auth/")
  ) {
    debugLogs.push("[middleware] desktop auth pending, redirecting to /desktop/auth/complete");
    logDebug(debugLogs);
    return NextResponse.redirect(new URL("/desktop/auth/complete", request.url));
  }

  // Public pages
  if (pathname === "/login" || pathname === "/signup" || pathname === "/invite") {
    if (user !== null) {
      // Honor safe invitation return paths with a token (e.g. /activate?token=…) before defaults.
      const nextRaw = request.nextUrl.searchParams.get("next");
      if (
        nextRaw
        && nextRaw.startsWith("/")
        && !nextRaw.startsWith("//")
        && nextRaw.startsWith("/activate?")
        && /(?:^|[?&])token=[^&]+/.test(nextRaw)
      ) {
        debugLogs.push(`[middleware] /login: honoring activate next=${nextRaw}`);
        logDebug(debugLogs);
        return NextResponse.redirect(new URL(nextRaw, request.url));
      }

      const platformAdminExists = await hasPlatformAdmin(user.id);
      debugLogs.push(`[middleware] /login: platformAdminExists=${platformAdminExists}`);
      if (platformAdminExists) {
        debugLogs.push(`[middleware] /login: redirecting to /admin`);
        logDebug(debugLogs);
        return NextResponse.redirect(new URL("/admin", request.url));
      }

      if (await hasResellerAdmin(user.id)) {
        if (readWorkspaceModeFromRequest() === "operator" && (await hasMembership(user.id))) {
          debugLogs.push(`[middleware] /login: reseller admin in operator mode → /dashboard`);
          logDebug(debugLogs);
          return NextResponse.redirect(new URL("/dashboard", request.url));
        }
        debugLogs.push(`[middleware] /login: redirecting to /reseller`);
        logDebug(debugLogs);
        return NextResponse.redirect(new URL("/reseller", request.url));
      }

      const membershipExists = await hasMembership(user.id);
      debugLogs.push(`[middleware] /login: membershipExists=${membershipExists}`);
      if (membershipExists) {
        debugLogs.push(`[middleware] /login: redirecting to /dashboard`);
        logDebug(debugLogs);
        return NextResponse.redirect(new URL("/dashboard", request.url));
      }

      const ownerAccessExists = await hasOwnerPortalAccess(user.id);
      debugLogs.push(`[middleware] /login: ownerAccessExists=${ownerAccessExists}`);
      if (ownerAccessExists) {
        debugLogs.push(`[middleware] /login: redirecting to /owner-portal/dashboard`);
        logDebug(debugLogs);
        return NextResponse.redirect(new URL("/owner-portal/dashboard", request.url));
      }

      debugLogs.push(`[middleware] /login: redirecting to /account-type`);
      logDebug(debugLogs);
      return NextResponse.redirect(new URL("/account-type", request.url));
    }
    debugLogs.push(`[middleware] /login: unauthenticated, showing login form`);
    logDebug(debugLogs);
    return response;
  }

  // Root path stays public so the marketplace landing page is the first page visitors see.
  if (pathname === "/" || pathname === "/marketplace") {
    return response;
  }

  // Marketplace seeker account area is paused: send users to login/dashboard flows instead.
  if (pathname === "/account" || pathname.startsWith("/account/")) {
    if (user === null) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (await hasPlatformAdmin(user.id)) {
      return NextResponse.redirect(new URL("/admin", request.url));
    }
    if (await hasMembership(user.id)) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
    return NextResponse.redirect(new URL("/account-type", request.url));
  }

  // Onboarding/account-type: only for authenticated users; platform admins skip to /admin
  if (pathname === "/account-type" || pathname === "/onboarding") {
    if (user === null) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (await hasPlatformAdmin(user.id)) {
      return NextResponse.redirect(new URL("/admin", request.url));
    }
    return response;
  }

  // Platform admin console
  if (pathname.startsWith("/admin")) {
    if (user === null) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (!(await hasPlatformAdmin(user.id))) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
    return response;
  }

  // Reseller partner console
  if (pathname.startsWith("/reseller")) {
    if (user === null) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (await hasPlatformAdmin(user.id)) {
      return NextResponse.redirect(new URL("/admin", request.url));
    }
    if (!(await hasResellerAdmin(user.id))) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
    return response;
  }

  // Printable finance reports use the same operator gate as the dashboard.
  if (pathname.startsWith("/reports")) {
    if (user === null) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (await hasPlatformAdmin(user.id)) {
      return NextResponse.redirect(new URL("/admin", request.url));
    }
    if (await hasResellerAdmin(user.id) && readWorkspaceModeFromRequest() !== "operator") {
      return NextResponse.redirect(new URL("/reseller", request.url));
    }
    return response;
  }

  // Dashboard: operators only (platform admins go to /admin)
  if (pathname.startsWith("/dashboard")) {
    if (user === null) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (await hasPlatformAdmin(user.id)) {
      return NextResponse.redirect(new URL("/admin", request.url));
    }
    if (await hasResellerAdmin(user.id) && readWorkspaceModeFromRequest() !== "operator") {
      return NextResponse.redirect(new URL("/reseller", request.url));
    }
    return response;
  }

  // Owner invite stays public for token handling.
  if (pathname === "/owner-portal/invite") {
    return response;
  }

  // Legacy owner login URL — always use the shared /login.
  if (pathname === "/owner-portal/login") {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // Owner portal dashboard: requires authenticated user with active owner access.
  if (pathname.startsWith("/owner-portal/dashboard") || pathname.startsWith("/owner-portal/reports")) {
    if (user === null) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (await hasPlatformAdmin(user.id)) {
      return NextResponse.redirect(new URL("/admin", request.url));
    }

    const ownerAccessExists = await hasOwnerPortalAccess(user.id);
    if (!ownerAccessExists) {
      return NextResponse.redirect(new URL("/account-type", request.url));
    }

    return response;
  }

  return response;
}

async function readValidatedBearerIdentity(request: NextRequest): Promise<{
  user: { id: string };
  client: ReturnType<typeof createServerClient>;
} | null> {
  const authorization = request.headers.get("authorization");
  const match = authorization?.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  if (!token) {
    return null;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !publishableKey) {
    return null;
  }

  const client = createServerClient(supabaseUrl, publishableKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    cookies: {
      getAll() {
        return [];
      },
      setAll() {
        // Bearer identity is request-scoped and must not write session cookies.
      }
    }
  });

  const { data, error } = await client.auth.getUser(token);
  if (error || data.user === null) {
    return null;
  }

  return { user: { id: data.user.id }, client };
}

// Utility: log debug info to server console (only in production)
function logDebug(logs: string[]): void {
  if (process.env.NODE_ENV === "production") {
    // eslint-disable-next-line no-console
    console.log(logs.join(" | "));
  }
}

export const config = {
  matcher: [
    "/",
    "/marketplace",
    "/maintenance",
    "/login",
    "/signup",
    "/account-type",
    "/account",
    "/account/:path*",
    "/onboarding",
    "/dashboard/:path*",
    "/reports/:path*",
    "/admin",
    "/admin/:path*",
    "/reseller",
    "/reseller/:path*",
    "/owner-portal/:path*",
    "/desktop/auth/complete",
    "/api/:path*"
  ]
};
