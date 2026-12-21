export type PropertyStatus = "active" | "archived";

export type PropertyManagementContext = "owned" | "managed";

export type PropertyType = "single_unit" | "multi_unit";

/** Building use. `mixed_use` is a residential building with retail units. Not a commercial lease product. */
export type PropertyUseClass = "residential" | "mixed_use";

export type PropertyOwnerType = "organization" | "client";

export interface Property {
  upperFloorCount?: number | null;
  id: string;
  organizationId: string;
  name: string;
  address: string;
  city: string;
  countryCode: string;
  propertyType: PropertyType;
  useClass: PropertyUseClass;
  yearBuilt: number | null;
  photoUrls: string[];
  ownerId: string;
  ownerName: string;
  ownerType: PropertyOwnerType;
  managementContext: PropertyManagementContext;
  clientId: string | null;
  clientName: string | null;
  status: PropertyStatus;
  createdAtIso: string;
}
