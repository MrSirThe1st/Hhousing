export type UnitStatus = "vacant" | "occupied" | "inactive";

/** Unit use. `retail` is ground-floor commerce inside a mixed-use building. */
export type UnitUseClass = "residential" | "retail";

export interface Unit {
  floorNumber?: number | null;
  id: string;
  organizationId: string;
  propertyId: string;
  unitNumber: string;
  useClass: UnitUseClass;
  monthlyRentAmount: number;
  depositAmount: number;
  currencyCode: string;
  bedroomCount: number | null;
  bathroomCount: number | null;
  sizeSqm: number | null;
  amenities: string[];
  features: string[];
  status: UnitStatus;
  createdAtIso: string;
}
