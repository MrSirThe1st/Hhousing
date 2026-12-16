import type {
  BrandMaintenanceSettings,
  GlobalMaintenanceSettings,
  PlatformMaintenanceSnapshot
} from "@hhousing/domain";

export type {
  BrandMaintenanceSettings,
  GlobalMaintenanceSettings,
  PlatformMaintenanceSnapshot
};

export interface SetGlobalMaintenanceInput {
  enabled: boolean;
  messageFr?: string | null;
  updatedByUserId: string;
}

export interface SetBrandMaintenanceInput {
  brandId: string;
  enabled: boolean;
  messageFr?: string | null;
  updatedByUserId: string;
}

export interface HostMaintenanceLookup {
  brandId: string;
  slug: string;
  displayName: string;
  primaryColor: string;
  logoUrl: string | null;
  supportEmail: string | null;
  brandMaintenanceEnabled: boolean;
  brandMaintenanceMessageFr: string | null;
  brandStatus: "active" | "inactive";
  globalMaintenanceEnabled: boolean;
  globalMaintenanceMessageFr: string | null;
}

export interface PlatformMaintenanceRepository {
  getSnapshot(): Promise<PlatformMaintenanceSnapshot>;
  setGlobalMaintenance(input: SetGlobalMaintenanceInput): Promise<GlobalMaintenanceSettings>;
  setBrandMaintenance(input: SetBrandMaintenanceInput): Promise<BrandMaintenanceSettings>;
  lookupHostMaintenance(hostname: string): Promise<HostMaintenanceLookup | null>;
}
