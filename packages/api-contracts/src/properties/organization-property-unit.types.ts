import type { Organization, OwnerType, Property, PropertyManagementContext, PropertyType, PropertyUseClass, Unit, UnitUseClass } from "@hhousing/domain";

export interface CreateOrganizationInput {
  name: string;
}

export interface CreateOrganizationOutput {
  organization: Organization;
}

export interface UpdateOrganizationInput {
  name: string;
  logoUrl?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  contactWhatsapp?: string | null;
  websiteUrl?: string | null;
  address?: string | null;
  emailSignature?: string | null;
  registrationNumber?: string | null;
  vatNumber?: string | null;
  capital?: string | null;
  country?: string | null;
  city?: string | null;
  state?: string | null;
  zipCode?: string | null;
}

export interface UpdateOrganizationOutput {
  organization: Organization;
}

export interface CreatePropertyInput {
  organizationId: string;
  name: string;
  address: string;
  city: string;
  countryCode: string;
  ownerId: string;
  propertyType: PropertyType;
  useClass?: PropertyUseClass;
  upperFloorCount?: number;
  yearBuilt?: number | null;
  photoUrls?: string[];
  unitTemplate?: CreatePropertyUnitTemplateInput;
  unitTemplates?: CreatePropertyUnitGroupInput[];
}

export interface CreatePropertyOutput {
  property: Property;
  units: Unit[];
}

export interface CreatePropertyUnitTemplateInput {
  monthlyRentAmount: number;
  depositAmount: number;
  currencyCode: string;
  bedroomCount?: number | null;
  bathroomCount?: number | null;
  sizeSqm?: number | null;
  amenities?: string[];
  features?: string[];
  floors?: number[];
  unitCount?: number;
  useClass?: UnitUseClass;
}

export interface CreatePropertyUnitGroupInput {
  useClass: UnitUseClass;
  unitCount: number;
  monthlyRentAmount: number;
  depositAmount: number;
  currencyCode: string;
  sizeSqm: number;
  floorLabel?: string;
  floorNumber?: number;
  bedroomCount?: number | null;
  bathroomCount?: number | null;
  amenities?: string[];
  features?: string[];
}

export interface CreateUnitInput {
  organizationId: string;
  propertyId: string;
  unitNumber: string;
  monthlyRentAmount: number;
  depositAmount?: number;
  currencyCode: string;
  bedroomCount?: number | null;
  bathroomCount?: number | null;
  sizeSqm?: number | null;
  amenities?: string[];
  features?: string[];
  useClass?: UnitUseClass;
}

export interface CreateUnitOutput {
  unit: Unit;
}

export interface PropertyWithUnitsView {
  property: Property;
  units: Unit[];
}

export interface ListPropertiesWithUnitsOutput {
  items: PropertyWithUnitsView[];
}

export interface ListPropertiesFilter {
  ownerId?: string;
  ownerType?: OwnerType;
  managementContext?: PropertyManagementContext;
}
