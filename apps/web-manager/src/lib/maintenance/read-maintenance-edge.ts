import type { SupabaseClient } from "@supabase/supabase-js";
import {
  classifyMaintenancePath,
  resolveEffectiveMaintenance,
  maintenanceJsonBody,
  shouldBypassMaintenanceGate
} from "./maintenance-policy";
import type { EffectiveMaintenanceState } from "@hhousing/domain";

export function readHostnameFromHeaders(
  getHeader: (name: string) => string | null
): string | null {
  const forwarded = getHeader("x-forwarded-host")?.split(",")[0]?.trim();
  const raw = (forwarded && forwarded.length > 0
    ? forwarded
    : getHeader("host")?.trim()) ?? null;
  if (!raw) {
    return null;
  }
  const withoutPort = raw.replace(/:\d+$/, "").trim().toLowerCase();
  return withoutPort.length > 0 ? withoutPort : null;
}

export function readHostnameFromRequest(request: Request): string | null {
  return readHostnameFromHeaders((name) => request.headers.get(name));
}

/**
 * Edge-safe maintenance lookup via public views (0082).
 * Schema missing → treat as inactive (fail open until migration applied).
 */
export async function resolveRequestMaintenanceState(
  supabase: SupabaseClient,
  hostname: string | null
): Promise<EffectiveMaintenanceState> {
  const inactive = resolveEffectiveMaintenance({
    globalEnabled: false,
    globalMessageFr: null,
    brandEnabled: false,
    brandMessageFr: null,
    brandId: null,
    brandDisplayName: null,
    brandPrimaryColor: null,
    brandLogoUrl: null,
    brandSupportEmail: null
  });

  try {
    const { data: globalRow, error: globalError } = await supabase
      .from("public_maintenance_global")
      .select("global_maintenance_enabled, global_maintenance_message_fr")
      .eq("id", "default")
      .maybeSingle();

    if (globalError) {
      return inactive;
    }

    let brand = {
      brandId: null as string | null,
      displayName: null as string | null,
      primaryColor: null as string | null,
      logoUrl: null as string | null,
      supportEmail: null as string | null,
      enabled: false,
      messageFr: null as string | null
    };

    if (hostname) {
      const { data: brandRow, error: brandError } = await supabase
        .from("public_brand_maintenance")
        .select(
          "brand_id, display_name, primary_color, logo_url, support_email, maintenance_enabled, maintenance_message_fr, brand_status"
        )
        .eq("hostname", hostname)
        .maybeSingle();

      if (!brandError && brandRow && brandRow.brand_status === "active") {
        brand = {
          brandId: brandRow.brand_id,
          displayName: brandRow.display_name,
          primaryColor: brandRow.primary_color,
          logoUrl: brandRow.logo_url,
          supportEmail: brandRow.support_email,
          enabled: brandRow.maintenance_enabled === true,
          messageFr: brandRow.maintenance_message_fr
        };
      }
    }

    return resolveEffectiveMaintenance({
      globalEnabled: globalRow?.global_maintenance_enabled === true,
      globalMessageFr: globalRow?.global_maintenance_message_fr ?? null,
      brandEnabled: brand.enabled,
      brandMessageFr: brand.messageFr,
      brandId: brand.brandId,
      brandDisplayName: brand.displayName,
      brandPrimaryColor: brand.primaryColor,
      brandLogoUrl: brand.logoUrl,
      brandSupportEmail: brand.supportEmail
    });
  } catch {
    return inactive;
  }
}

export {
  classifyMaintenancePath,
  maintenanceJsonBody,
  resolveEffectiveMaintenance,
  shouldBypassMaintenanceGate
};
