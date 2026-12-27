export function invitationToken(value: unknown): string | null {
  return typeof value === "string" && value.trim() && value.length <= 2048 ? value.trim() : null;
}

// A separate, unassociated path keeps browser activation from relaunching the app.
export function activationUrl(baseUrl: string, token: string): string {
  return new URL("/tenant/activate#token=" + encodeURIComponent(token), baseUrl).href;
}
