// DEBUG: Add logging for production routing issues
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { applyMobileCorsHeaders } from "./lib/mobile-cors";
import { safeNextPath } from "./lib/brand/invite-signup";
import { readDesktopAuthState } from "./lib/desktop-auth/cookie";
import {
  classifyMaintenancePath,
  maintenanceJsonBody,
  readHostnameFromRequest,
  resolveRequestMaintenanceState,
  shouldBypassMaintenanceGate
} from "./lib/maintenance/read-maintenance-edge";
import { listWorkspaceKindsFromSupabase } from "./lib/auth/list-workspace-kinds-edge";
import { type WorkspaceKind } from "./lib/auth/workspace-mode";

export async function middleware(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  // Mobile tenant API is called from Expo (native + web). Browsers need CORS.
  if (pathname.startsWith("/api/mobile") && request.method === "OPTIONS") {
    const preflight = new NextResponse(null, { status: 204 });
    applyMobileCorsHeaders(preflight.headers, request);
    return preflight;
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-hh-pathname", pathname);
  let response = NextResponse.next({ request: { headers: requestHeaders } });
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
          response = NextResponse.next({ request: { headers: requestHeaders } });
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

  const hostname = readHostnameFromRequest(request);

  async function listWorkspaceKinds(userId: string): Promise<WorkspaceKind[]> {
    return listWorkspaceKindsFromSupabase(supabase, userId, hostname);
  }

  function homeForKind(kind: WorkspaceKind): string {
    if (kind === "platform") return "/admin";
    if (kind === "reseller") return "/reseller";
    if (kind === "operator") return "/dashboard";
    return "/owner-portal/dashboard";
  }

  async function hasMembership(userId: string): Promise<boolean> {
    return (await listWorkspaceKinds(userId)).includes("operator");
  }

  async function hasOwnerPortalAccess(userId: string): Promise<boolean> {
    return (await listWorkspaceKinds(userId)).includes("owner");
  }

  async function hasResellerAdmin(userId: string): Promise<boolean> {
    return (await listWorkspaceKinds(userId)).includes("reseller");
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
    const mobileResponse = NextResponse.next({ request: { headers: requestHeaders } });
    applyMobileCorsHeaders(mobileResponse.headers, request);
    return mobileResponse;
  }

  // Non-mobile APIs matched only for maintenance; pass through afterward.
  if (pathname.startsWith("/api/")) {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // The tenant activation token is independent of any manager signed in on this device.
  if (pathname === "/invite" && request.nextUrl.searchParams.get("token")?.trim()) {
    return response;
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
      const nextRaw = safeNextPath(request.nextUrl.searchParams.get("next"));
      if (
        nextRaw
        && nextRaw !== "/login"
      ) {
        debugLogs.push(`[middleware] /login: honoring next=${nextRaw}`);
        logDebug(debugLogs);
        return NextResponse.redirect(new URL(nextRaw, request.url));
      }

      const kinds = await listWorkspaceKinds(user.id);
      debugLogs.push(`[middleware] /login: workspaces=${kinds.join(",") || "none"}`);
      if (kinds.length >= 2) {
        debugLogs.push(`[middleware] /login: redirecting to /select-workspace`);
        logDebug(debugLogs);
        return NextResponse.redirect(new URL("/select-workspace", request.url));
      }
      if (kinds.length === 1 && kinds[0]) {
        const destination = homeForKind(kinds[0]);
        debugLogs.push(`[middleware] /login: redirecting to ${destination}`);
        logDebug(debugLogs);
        return NextResponse.redirect(new URL(destination, request.url));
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
    const kinds = await listWorkspaceKinds(user.id);
    if (kinds.length >= 2) {
      return NextResponse.redirect(new URL("/select-workspace", request.url));
    }
    if (kinds.length === 1 && kinds[0]) {
      return NextResponse.redirect(new URL(homeForKind(kinds[0]), request.url));
    }
    return NextResponse.redirect(new URL("/account-type", request.url));
  }

  // Onboarding/account-type: only for authenticated users; platform admins skip to /admin
  if (pathname === "/account-type" || pathname === "/onboarding") {
    if (user === null) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    return response;
  }

  if (pathname === "/select-workspace") {
    if (user === null) {
      return NextResponse.redirect(new URL("/login", request.url));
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
    if (!(await hasMembership(user.id))) {
      const kinds = await listWorkspaceKinds(user.id);
      if (kinds.length === 1 && kinds[0]) {
        return NextResponse.redirect(new URL(homeForKind(kinds[0]), request.url));
      }
      if (kinds.length >= 2) {
        return NextResponse.redirect(new URL("/select-workspace", request.url));
      }
      return NextResponse.redirect(new URL("/account-type", request.url));
    }
    return response;
  }

  // Dashboard: operators with an active membership. Cookies are not authorization.
  if (pathname.startsWith("/dashboard")) {
    if (user === null) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (!(await hasMembership(user.id))) {
      const kinds = await listWorkspaceKinds(user.id);
      if (kinds.length === 1 && kinds[0]) {
        return NextResponse.redirect(new URL(homeForKind(kinds[0]), request.url));
      }
      if (kinds.length >= 2) {
        return NextResponse.redirect(new URL("/select-workspace", request.url));
      }
      return NextResponse.redirect(new URL("/account-type", request.url));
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
    "/activate-reseller-admin",
    "/owner-portal/:path*",
    "/desktop/auth/complete",
    "/select-workspace",
    "/api/:path*"
  ]
};
