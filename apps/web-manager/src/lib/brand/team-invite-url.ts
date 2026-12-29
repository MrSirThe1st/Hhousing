import type { AuthSession } from "@hhousing/api-contracts";
import { createOrganizationPropertyUnitRepositoryFromEnv } from "@hhousing/data-access";
import { getRequestBrandResolution } from "./resolve-request-brand";

// Never construct an emailed token URL from an untrusted Host header.
export async function teamInviteUrl(session: AuthSession | null): Promise<string | null> {
  if (session?.role !== "operator") return null;
  const resolution = await getRequestBrandResolution();
  const repository = createOrganizationPropertyUnitRepositoryFromEnv(process.env);
  if (!resolution.success || !repository.success) return null;
  const org = await repository.data.getOrganizationById(session.organizationId);
  if (!org || org.status !== "active" || org.brandId !== resolution.brand.id) return null;
  const { host, brand } = resolution;
  if (!host || host.brandId !== org.brandId || !/^[a-z0-9.-]+$/i.test(host.hostname)) return null;
  // The synthetic Orbit base uses localhost:3010, but only orbit.localhost resolves to Orbit.
  const local = host.environment === "development" &&
    (host.hostname === "localhost" || host.hostname.endsWith(".localhost") || host.hostname === "127.0.0.1");
  const url = new URL("/team-invite", (local ? "http://" : "https://") + host.hostname);
  if (local) {
    const base = brand.appBaseUrl || process.env.TEAM_MEMBER_INVITE_URL_BASE;
    if (base && URL.canParse(base)) url.port = new URL(base).port;
  }
  return url.href;
}
