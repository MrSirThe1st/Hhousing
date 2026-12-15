import { cache } from "react";
import { unstable_noStore as noStore } from "next/cache";
import {
  harakaInterimPresentation,
  hostNotAllowedPresentation,
  toBrandPresentation,
  type BrandPresentation
} from "./brand-presentation";
import { getRequestBrandResolution } from "./resolve-request-brand";

/**
 * Presentation tokens for layout chrome.
 * - Success → brand tokens
 * - repository_unavailable (pre-0080) → interim Haraka chrome only (not host auth)
 * - host_not_allowed / brand_inactive → neutral chrome (never Haraka impersonation)
 */
export const getRequestBrandPresentation = cache(async function getRequestBrandPresentation(): Promise<BrandPresentation> {
  noStore();
  const resolution = await getRequestBrandResolution();
  if (resolution.success) {
    return toBrandPresentation(resolution.brand);
  }
  if (
    resolution.code === "host_not_allowed"
    || resolution.code === "brand_inactive"
  ) {
    return hostNotAllowedPresentation();
  }
  // repository_unavailable / hostname_missing → interim chrome only
  return harakaInterimPresentation();
});
