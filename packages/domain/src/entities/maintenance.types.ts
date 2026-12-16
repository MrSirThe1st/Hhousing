export interface GlobalMaintenanceSettings {
  enabled: boolean;
  messageFr: string | null;
  updatedAtIso: string | null;
  updatedByUserId: string | null;
}

export interface BrandMaintenanceSettings {
  brandId: string;
  slug: string;
  displayName: string;
  enabled: boolean;
  messageFr: string | null;
  status: "active" | "inactive";
}

export interface PlatformMaintenanceSnapshot {
  global: GlobalMaintenanceSettings;
  brands: BrandMaintenanceSettings[];
}

export interface EffectiveMaintenanceState {
  active: boolean;
  scope: "none" | "global" | "brand" | "global_and_brand";
  messageFr: string;
  brandId: string | null;
  brandDisplayName: string | null;
  brandPrimaryColor: string | null;
  brandLogoUrl: string | null;
  brandSupportEmail: string | null;
}

export const DEFAULT_MAINTENANCE_MESSAGE_FR =
  "La plateforme est temporairement en maintenance. Merci de réessayer dans quelques minutes.";
