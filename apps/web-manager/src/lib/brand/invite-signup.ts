/** Parse a safe internal next path pointing at invitation activation with a token. */

export function safeNextPath(raw: string | null | undefined): string | null {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(raw)) {
    return null;
  }
  return raw;
}

/**
 * Invitation-linked signup is allowed only when next is `/activate?token=…`
 * with a non-empty token. Bare `/activate` or `/activate?` must not bypass
 * invitation_only registration UI.
 */
export function invitationSignupTokenFromNext(path: string | null): string | null {
  if (!path) {
    return null;
  }
  if (
    path !== "/activate"
    && !path.startsWith("/activate?")
    && path !== "/activate-reseller-admin"
    && !path.startsWith("/activate-reseller-admin?")
  ) {
    return null;
  }
  try {
    const parsed = new URL(path, "http://hhousing.local");
    if (parsed.pathname !== "/activate" && parsed.pathname !== "/activate-reseller-admin") {
      return null;
    }
    const token = parsed.searchParams.get("token")?.trim() ?? "";
    return token.length > 0 ? token : null;
  } catch {
    return null;
  }
}

export function isInvitationSignupNext(path: string | null): boolean {
  return invitationSignupTokenFromNext(path) != null;
}
