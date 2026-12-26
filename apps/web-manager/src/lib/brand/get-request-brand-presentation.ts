import { cache } from "react";
import { unstable_noStore as noStore } from "next/cache";
import { headers } from "next/headers";
import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";
import {
  harakaInterimPresentation,
  hostNotAllowedPresentation,
  applyResellerPresentation,
  toBrandPresentation,
  type BrandPresentation
} from "./brand-presentation";
import { getRequestBrandResolution, readRequestHostname } from "./resolve-request-brand";
import { canPublicSelfServe } from "./registration-policy";

/**
 * Presentation tokens for layout chrome.
 * - Success → brand tokens (+ public registration policy when 0084 attribution works)
 * - repository_unavailable (pre-0080) → interim Haraka chrome only (not host auth)
 * - host_not_allowed / brand_inactive → neutral chrome (never Haraka impersonation)
 */
export const getRequestBrandPresentation = cache(async function getRequestBrandPresentation(): Promise<BrandPresentation> {
  noStore();
  const resolution = await getRequestBrandResolution();
  if (resolution.success) {
    const base = toBrandPresentation(resolution.brand);
    if (base.isHarakaDirect) {
      return { ...base, allowsPublicRegistration: true };
    }
    try {
      const headerStore = await headers();
      const hostname = readRequestHostname(headerStore);
      if (!hostname) {
        return { ...base, allowsPublicRegistration: false };
      }
      const repo = createBrandResellerRepositoryFromEnv(process.env);
      const attribution = await repo.resolveResellerAttribution(hostname);
      const allows = canPublicSelfServe({
        isHarakaDirect: false,
        reseller: attribution?.reseller ?? null
      });
      const presented = attribution?.reseller
        ? applyResellerPresentation(base, attribution.reseller)
        : base;
      return { ...presented, allowsPublicRegistration: allows };
    } catch {
      return { ...base, allowsPublicRegistration: false };
    }
  }
  if (
    resolution.code === "host_not_allowed"
    || resolution.code === "brand_inactive"
  ) {
    return hostNotAllowedPresentation();
  }
  return harakaInterimPresentation();
});
