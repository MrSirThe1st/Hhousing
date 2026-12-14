import { cache } from "react";
import { headers } from "next/headers";
import {
  createBrandResellerRepositoryFromEnv,
  type BrandResellerRepository
} from "@hhousing/data-access";
import type { Brand, BrandHost } from "@hhousing/domain";

export type ResolveBrandFailureCode =
  | "host_not_allowed"
  | "brand_inactive"
  | "repository_unavailable"
  | "hostname_missing";

export type ResolveBrandResult =
  | { success: true; brand: Brand; host: BrandHost | null }
  | { success: false; code: ResolveBrandFailureCode; error: string };

export type HostnameHeaderSource = {
  get(name: string): string | null;
};

/**
 * Prefer x-forwarded-host (first value) then Host. Strips port and lowercases.
 * Never invents a default hostname.
 */
export function readRequestHostname(headerSource: HostnameHeaderSource): string | null {
  const forwarded = headerSource.get("x-forwarded-host")?.split(",")[0]?.trim();
  const raw = (forwarded && forwarded.length > 0
    ? forwarded
    : headerSource.get("host")?.trim()) ?? null;

  if (!raw) {
    return null;
  }

  const withoutPort = raw.replace(/:\d+$/, "").trim().toLowerCase();
  return withoutPort.length > 0 ? withoutPort : null;
}

export function isHarakaDirectBrand(brand: Pick<Brand, "slug">): boolean {
  return brand.slug === "haraka";
}

function isSchemaUnavailableError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  return (
    error.message === "BRAND_SCHEMA_UNAVAILABLE"
    || /BRAND_SCHEMA_UNAVAILABLE/i.test(error.message)
    || /DATABASE_URL|connection string|readDatabaseEnv/i.test(error.message)
  );
}

/**
 * Strict hostname → brand resolution. Unknown hosts never fall back to Haraka.
 * Missing 0080 schema → repository_unavailable (callers may keep Haraka-only interim
 * without inventing a brand for the host).
 */
export async function resolveBrandForHostname(
  hostname: string | null,
  deps?: { repository?: BrandResellerRepository }
): Promise<ResolveBrandResult> {
  if (!hostname) {
    return {
      success: false,
      code: "hostname_missing",
      error: "Request hostname is required for brand resolution"
    };
  }

  let repository: BrandResellerRepository;
  try {
    repository = deps?.repository ?? createBrandResellerRepositoryFromEnv(process.env);
  } catch (error) {
    if (isSchemaUnavailableError(error)) {
      return {
        success: false,
        code: "repository_unavailable",
        error: "Brand repository unavailable (schema or database env)"
      };
    }
    throw error;
  }

  try {
    const [brand, host] = await Promise.all([
      repository.getBrandByHostname(hostname),
      repository.getBrandHostByHostname(hostname)
    ]);

    if (!brand) {
      return {
        success: false,
        code: "host_not_allowed",
        error: `Hostname not allowlisted for any brand: ${hostname}`
      };
    }

    if (brand.status !== "active") {
      return {
        success: false,
        code: "brand_inactive",
        error: `Brand is inactive: ${brand.slug}`
      };
    }

    return { success: true, brand, host };
  } catch (error) {
    if (isSchemaUnavailableError(error)) {
      return {
        success: false,
        code: "repository_unavailable",
        error: "Brand schema unavailable (migration 0080 not applied)"
      };
    }
    throw error;
  }
}

/** Request-scoped brand resolution from Next.js headers. */
export const getRequestBrandResolution = cache(async function getRequestBrandResolution(): Promise<ResolveBrandResult> {
  try {
    const headerStore = await headers();
    const hostname = readRequestHostname(headerStore);
    return resolveBrandForHostname(hostname);
  } catch {
    // Outside a Next request (unit tests / non-RSC) — do not invent a brand host.
    // Treat as repository_unavailable so membership resolution stays usable until
    // a real request provides Host / x-forwarded-host.
    return {
      success: false,
      code: "repository_unavailable",
      error: "Request headers unavailable for brand resolution"
    };
  }
});
