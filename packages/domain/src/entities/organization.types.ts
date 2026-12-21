export type OrganizationStatus = "active" | "suspended";

export type PlatformExperience = "entreprise" | "individual";

export type OrganizationKind = "customer" | "platform_operating" | "reseller_operating";

export type OrganizationVerificationStatus = "unverified" | "verified";

export function isOfficialOrganizationKind(kind: OrganizationKind | null | undefined): boolean {
  return kind === "platform_operating" || kind === "reseller_operating";
}

export interface Organization {
  id: string;
  name: string;
  platformExperience: PlatformExperience;
  logoUrl: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  contactWhatsapp: string | null;
  websiteUrl: string | null;
  address: string | null;
  emailSignature: string | null;
  status: OrganizationStatus;
  createdAtIso: string;
  registrationNumber?: string | null;
  vatNumber?: string | null;
  capital?: string | null;
  country?: string | null;
  city?: string | null;
  state?: string | null;
  zipCode?: string | null;
  /** Presentation currency (0075); does not rewrite historical operational rows. */
  reportingCurrency?: string;
  /** Platform/reseller brand chrome (0080). Haraka-direct orgs use brand_haraka. */
  brandId?: string;
  /** Null = Haraka-direct customer; set for reseller portfolio customers. */
  resellerId?: string | null;
  /** customer = independent/reseller customer; official kinds are internal operating orgs. */
  orgKind?: OrganizationKind;
  /** Persisted organization owner. Runtime authorization must not infer this from created_at. */
  principalUserId?: string | null;
  /** Platform-controlled verification. Never grants permissions or entitlements. */
  verificationStatus?: OrganizationVerificationStatus;
}
