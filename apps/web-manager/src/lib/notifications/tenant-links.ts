import type { Organization } from "@hhousing/domain";
import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";

export function defaultInviteUrl() {
  return process.env.MOBILE_TENANT_INVITE_URL_BASE?.trim() ||
    new URL("/invite", process.env.NEXT_PUBLIC_APP_URL || "https://www.harakaproperty.com").href;
}

export async function tenantInviteUrl(org: Organization | null, fallback: string) {
  const brand = org?.brandId && org.brandId !== "brand_haraka"
    ? await createBrandResellerRepositoryFromEnv(process.env).getBrandById(org.brandId) : null;
  const url = brand?.appBaseUrl ? new URL("/invite", brand.appBaseUrl) : new URL(fallback);
  if (url.username || url.password || (url.protocol !== "https:" &&
      !(url.hostname === "localhost" && url.protocol === "http:"))) throw new Error("INVALID_INVITE_URL");
  url.hash = "";
  url.searchParams.delete("token");
  return url.href;
}
