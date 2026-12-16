import type { OrganizationCookieOptions } from "../brand/organization-cookie";
import { selectedOrganizationCookieOptions } from "../brand/organization-cookie";

export const WORKSPACE_MODE_COOKIE = "hh_workspace_mode";

export type WorkspaceMode = "reseller" | "operator";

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

export function readWorkspaceMode(cookieStore: WorkspaceCookieReader): WorkspaceMode {
  const value = cookieStore.get(WORKSPACE_MODE_COOKIE)?.value?.trim();
  if (value === "operator") {
    return "operator";
  }
  return "reseller";
}

export function writeWorkspaceMode(cookieStore: WorkspaceCookieWriter, mode: WorkspaceMode): void {
  cookieStore.set(WORKSPACE_MODE_COOKIE, mode, workspaceModeCookieOptions());
}