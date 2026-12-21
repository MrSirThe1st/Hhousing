import type {
  Brand,
  BrandHost,
  CommercialPackage,
  CoreModuleKey,
  Organization,
  OrganizationSubscription,
  OrganizationSubscriptionStatus,
  PackageEntitlement,
  ProvisioningAdminRole,
  ProvisioningRequest,
  ProvisioningRequestStatus,
  Reseller,
  ResellerCustomerInvitation
} from "@hhousing/domain";

export interface ActiveResellerAdminRecord {
  resellerId: string;
  brandId: string;
}

export interface CommercialPackageWithEntitlements {
  package: CommercialPackage;
  entitlements: PackageEntitlement[];
}

export interface CreateProvisioningRequestInput {
  id: string;
  resellerId: string;
  requestedByUserId: string;
  organizationName: string;
  packageId: string;
  contactEmail: string;
  contactName?: string | null;
  adminRole: ProvisioningAdminRole;
  notes?: string | null;
  idempotencyKey?: string | null;
}

export interface FulfillProvisioningRequestInput {
  requestId: string;
  activatedByUserId: string;
  /** Auth user who becomes the org bootstrap admin membership. */
  adminUserId: string;
  organizationId: string;
  membershipId: string;
  subscriptionId: string;
}

export interface FulfillProvisioningRequestResult {
  alreadyActivated: boolean;
  organization: Organization;
  request: ProvisioningRequest;
  subscription: OrganizationSubscription;
  membershipId: string;
}

export interface UpdateSubscriptionStatusInput {
  organizationId: string;
  toStatus: OrganizationSubscriptionStatus;
  actor: "reseller_admin" | "platform_admin";
  updatedByUserId: string;
}

export interface CreateCommercialPackageInput {
  id: string;
  resellerId: string;
  code: string;
  name: string;
  description?: string | null;
  /** Defaults: all CORE modules enabled when omitted. */
  entitlements?: ReadonlyArray<{ moduleKey: CoreModuleKey; enabled: boolean }>;
}

export interface UpdatePackageEntitlementsInput {
  packageId: string;
  expectedResellerId: string;
  entitlements: ReadonlyArray<{ moduleKey: CoreModuleKey; enabled: boolean }>;
}

export interface ListProvisioningRequestsInput {
  resellerId?: string;
  statuses?: readonly ProvisioningRequestStatus[];
  limit?: number;
}

export interface GrantResellerAdminInput {
  userId: string;
  resellerId: string;
  createdByUserId: string;
}

export interface ResellerCommercialUsageRow {
  organizationId: string;
  organizationName: string;
  organizationStatus: "active" | "suspended";
  packageId: string;
  packageCode: string;
  packageName: string;
  subscriptionStatus: OrganizationSubscriptionStatus;
  propertyCount: number;
  unitCount: number;
}

export interface ResellerCommercialUsageAggregate {
  resellerId: string;
  organizationCount: number;
  propertyCount: number;
  unitCount: number;
  rows: ResellerCommercialUsageRow[];
}

export interface CreateResellerCustomerInvitationInput {
  id: string;
  resellerId: string;
  brandId: string;
  packageId: string;
  organizationName: string;
  contactEmail: string;
  contactName?: string | null;
  adminRole: ProvisioningAdminRole;
  expiresAtIso: string;
  createdByUserId: string;
}

export interface AcceptResellerCustomerInvitationInput {
  tokenHash: string;
  adminUserId: string;
  organizationId: string;
  membershipId: string;
  subscriptionId: string;
  expectedBrandId: string;
}

export interface AcceptResellerCustomerInvitationResult {
  organization: Organization;
  invitation: ResellerCustomerInvitation;
  subscription: OrganizationSubscription;
  membershipId: string;
  alreadyAccepted: boolean;
}

export interface CreatePublicResellerOrganizationInput {
  organizationId: string;
  membershipId: string;
  subscriptionId: string;
  name: string;
  brandId: string;
  resellerId: string;
  adminUserId: string;
  adminRole: ProvisioningAdminRole;
  canOwnProperties: boolean;
  contactEmail: string | null;
  packageId: string;
}

export interface CreatePublicResellerOrganizationResult {
  organization: Organization;
  subscription: OrganizationSubscription;
  membershipId: string;
}

export interface BrandResellerRepository {
  getBrandById(brandId: string): Promise<Brand | null>;
  getBrandByHostname(hostname: string): Promise<Brand | null>;
  getBrandHostByHostname(hostname: string): Promise<BrandHost | null>;
  listBrandHosts(brandId: string): Promise<BrandHost[]>;
  resolveResellerAttribution(hostname: string): Promise<{
    brand: Brand;
    host: BrandHost;
    reseller: Reseller;
  } | null>;
  getResellerById(resellerId: string): Promise<Reseller | null>;
  getDefaultPackageForReseller(resellerId: string): Promise<CommercialPackage | null>;

  isActiveResellerAdmin(userId: string, brandId?: string | null): Promise<ActiveResellerAdminRecord | null>;
  grantResellerAdmin(input: GrantResellerAdminInput): Promise<ActiveResellerAdminRecord>;

  /** Organization row including brand_id / reseller_id (null reseller = Haraka-direct). */
  getOrganizationById(organizationId: string): Promise<Organization | null>;

  listPackagesForReseller(resellerId: string): Promise<CommercialPackage[]>;
  getPackageWithEntitlements(
    packageId: string,
    expectedResellerId?: string
  ): Promise<CommercialPackageWithEntitlements | null>;
  createPackage(
    input: CreateCommercialPackageInput
  ): Promise<CommercialPackageWithEntitlements>;
  updatePackageEntitlements(
    input: UpdatePackageEntitlementsInput
  ): Promise<CommercialPackageWithEntitlements>;

  getOrganizationSubscription(
    organizationId: string
  ): Promise<OrganizationSubscription | null>;
  updateSubscriptionStatus(
    input: UpdateSubscriptionStatusInput
  ): Promise<OrganizationSubscription>;

  createProvisioningRequest(
    input: CreateProvisioningRequestInput
  ): Promise<ProvisioningRequest>;
  getProvisioningRequestById(
    requestId: string
  ): Promise<ProvisioningRequest | null>;
  listProvisioningRequests(
    input: ListProvisioningRequestsInput
  ): Promise<ProvisioningRequest[]>;
  fulfillProvisioningRequest(
    input: FulfillProvisioningRequestInput
  ): Promise<FulfillProvisioningRequestResult>;

  createResellerCustomerInvitation(
    input: CreateResellerCustomerInvitationInput
  ): Promise<{ invitation: ResellerCustomerInvitation; rawToken: string }>;
  getResellerCustomerInvitationByTokenHash(
    tokenHash: string
  ): Promise<ResellerCustomerInvitation | null>;
  listResellerCustomerInvitations(
    resellerId: string
  ): Promise<ResellerCustomerInvitation[]>;
  revokeResellerCustomerInvitation(
    id: string,
    expectedResellerId: string
  ): Promise<ResellerCustomerInvitation>;
  acceptResellerCustomerInvitation(
    input: AcceptResellerCustomerInvitationInput
  ): Promise<AcceptResellerCustomerInvitationResult>;
  createPublicResellerOrganization(
    input: CreatePublicResellerOrganizationInput
  ): Promise<CreatePublicResellerOrganizationResult>;

  listResellerCommercialUsage(
    resellerId: string
  ): Promise<ResellerCommercialUsageAggregate>;
}

export type { CoreModuleKey, ProvisioningRequestStatus };
