export const SELECTED_ORGANIZATION_COOKIE = "hh_selected_organization_id";

const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export type CookieReader = {
  get(name: string): { value: string } | undefined;
};

export type OrganizationCookieOptions = {
  httpOnly: true;
  sameSite: "lax";
  path: "/";
  maxAge: number;
  secure: boolean;
};

export type CookieWriter = {
  set(name: string, value: string, options: OrganizationCookieOptions): void;
  delete(name: string): void;
};

export function selectedOrganizationCookieOptions(
  maxAge = COOKIE_MAX_AGE_SECONDS
): OrganizationCookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge,
    secure: process.env.NODE_ENV === "production"
  };
}

export function readSelectedOrganizationId(cookieStore: CookieReader): string | null {
  const value = cookieStore.get(SELECTED_ORGANIZATION_COOKIE)?.value?.trim();
  return value && value.length > 0 ? value : null;
}

export function writeSelectedOrganizationId(
  cookieStore: CookieWriter,
  organizationId: string
): void {
  const id = organizationId.trim();
  cookieStore.set(SELECTED_ORGANIZATION_COOKIE, id, selectedOrganizationCookieOptions());
}

export function clearSelectedOrganizationId(cookieStore: CookieWriter): void {
  cookieStore.delete(SELECTED_ORGANIZATION_COOKIE);
}
