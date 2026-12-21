import type { ResolveBrandResult } from "./resolve-request-brand";

/** Sentinel brand id that matches no organization or reseller brand. */
export const UNRESOLVED_BRAND_FILTER_ID = "__brand_unresolved__";

/**
 * Authorization brand filter. Unresolved, inactive, or missing hosts fail closed.
 * Presentation chrome may still use interim branding separately.
 */
export function requestBrandIdForAuthorization(resolution: ResolveBrandResult): string {
  if (resolution.success) {
    return resolution.brand.id;
  }
  return UNRESOLVED_BRAND_FILTER_ID;
}

export function brandResolutionAllowsAuthorization(resolution: ResolveBrandResult): boolean {
  return resolution.success;
}
