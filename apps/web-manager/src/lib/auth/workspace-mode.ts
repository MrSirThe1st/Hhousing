import type { OrganizationCookieOptions } from "../brand/organization-cookie";
import { selectedOrganizationCookieOptions } from "../brand/organization-cookie";

export const WORKSPACE_MODE_COOKIE = "hh_workspace_mode";

export type WorkspaceKind = "platform" | "reseller" | "operator" | "owner";

/** @deprecated Use WorkspaceKind. Kept for existing workspace-mode call sites. */
export type WorkspaceMode = WorkspaceKind;

export type WorkspaceCookieReader = {
  get(name: string): { value: string } | undefined;
};

export type WorkspaceCookieWriter = {
  set(name: string, value: string, options: OrganizationCookieOptions): void;
};

export function workspaceModeCookieOptions(
  maxAge?: number
): OrganizationCookieOptions {
  return selectedOrganizationCookieOptions(maxAge);
}

export function parseWorkspaceKind(value: string | null | undefined): WorkspaceKind | null {
  if (value === "platform" || value === "reseller" || value === "operator" || value === "owner") {
    return value;
  }
  return null;
}

export function readWorkspaceMode(cookieStore: WorkspaceCookieReader): WorkspaceKind | null {
  return parseWorkspaceKind(cookieStore.get(WORKSPACE_MODE_COOKIE)?.value?.trim());
}

export function writeWorkspaceMode(cookieStore: WorkspaceCookieWriter, mode: WorkspaceKind): void {
  cookieStore.set(WORKSPACE_MODE_COOKIE, mode, workspaceModeCookieOptions());
}

export function workspaceHomePath(kind: WorkspaceKind): string {
  switch (kind) {
    case "platform":
      return "/admin";
    case "reseller":
      return "/reseller";
    case "operator":
      return "/dashboard";
    case "owner":
      return "/owner-portal/dashboard";
  }
}

export function workspaceKindFromPath(pathname: string | null | undefined): WorkspaceKind | null {
  if (!pathname) {
    return null;
  }
  if (pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) {
    return "platform";
  }
  if (pathname.startsWith("/reseller") || pathname.startsWith("/api/reseller")) {
    return "reseller";
  }
  if (pathname.startsWith("/owner-portal") || pathname.startsWith("/api/owner-portal")) {
    return "owner";
  }
  if (
    pathname.startsWith("/dashboard")
    || pathname.startsWith("/reports")
    || pathname.startsWith("/api/")
  ) {
    return "operator";
  }
  return null;
}
