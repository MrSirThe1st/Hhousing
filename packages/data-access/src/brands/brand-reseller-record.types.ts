import type {
  Brand,
  BrandHost,
  CommercialPackage,
  CommercialPackageBillingPeriod,
  CommercialPackageStatus,
  CoreModuleKey,
  CustomerRegistrationMode,
  Organization,
  OrganizationSubscription,
  OrganizationSubscriptionStatus,
  PackageEntitlement,
  ProvisioningAdminRole,
  ProvisioningRequest,
  ProvisioningRequestStatus,
  Reseller,
  ResellerAdminAssignment,
  ResellerAdminInvitation,
  ResellerAdminPermissions,
  ResellerCustomerInvitation
} from "@hhousing/domain";

export interface ActiveResellerAdminRecord {
  resellerId: string;
  brandId: string;
}

export interface ResellerCustomerIdentity {
  id: string;
  name: string;
  status: Organization["status"];
  address: string | null;
  city: string | null;
  country: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
}

export interface ResellerCustomerDetail {
  organization: ResellerCustomerIdentity;
  packageId: string;
  packageCode: string;
  packageName: string;
  subscriptionStatus: OrganizationSubscriptionStatus;
  subscriptionStartsAtIso: string | null;
  subscriptionEndsAtIso: string | null;
  subscriptionUpdatedAtIso: string;
  propertyCount: number;
  unitCount: number;
  principalUserId: string | null;
  principalEmail: string | null;
  commercialContactEmail: string | null;
  commercialContactName: string | null;
  registrationSource: string | null;
  registeredAtIso: string;
  activatedAtIso: string | null;
}

export interface ResellerDashboardStats {
  totalCustomers: number;
  activeCustomers: number;
  pendingActivations: number;
  pendingInvitations: number;
  pendingProvisioning: number;
  propertyCount: number;
  unitCount: number;
  complimentaryOperatingOrgCount: number;
  subscriptionBreakdown: Record<OrganizationSubscriptionStatus, number>;
  customerGrowth: Array<{ month: string; count: number }>;
}

export interface ResellerCommercialReport {
  resellerId: string;
  generatedAtIso: string;
  totalCustomers: number;
  billableCustomers: number;
  complimentaryOrganizations: number;
  activeSubscriptions: number;
  propertyCount: number;
  unitCount: number;
  subscriptionDistribution: Array<{ status: OrganizationSubscriptionStatus; count: number }>;
  packageAdoption: Array<{
    packageId: string;
    packageName: string;
    customerCount: number;
    propertyCount: number;
    unitCount: number;
  }>;
  customerGrowth: Array<{ month: string; count: number }>;
  customers: ResellerCommercialUsageRow[];
}

export interface ResellerAuditLogRecord {
  id: string;
  actorUserId: string;
  actorEmail: string | null;
  actionKey: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown>;
  createdAtIso: string;
}

export interface UpdateResellerProfileInput {
  resellerId: string;
  displayName?: string;
  legalName?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  contactWhatsapp?: string | null;
  websiteUrl?: string | null;
  address?: string | null;
  city?: string | null;
  country?: string | null;
  primaryColor?: string | null;
  logoUrl?: string | null;
  logoDarkUrl?: string | null;
  faviconUrl?: string | null;
  supportEmail?: string | null;
  supportPhone?: string | null;
  supportHours?: string | null;
  customerRegistrationMode?: CustomerRegistrationMode;
}

export interface UpdateCommercialPackageInput {
  packageId: string;
  expectedResellerId: string;
  name?: string;
  description?: string | null;
  status?: CommercialPackageStatus;
  isDefault?: boolean;
  listPriceAmount?: number | null;
  listPriceCurrency?: "USD" | "CDF";
  billingPeriod?: CommercialPackageBillingPeriod;
}

export interface AssignCustomerPackageInput {
  organizationId: string;
  expectedResellerId: string;
  packageId: string;
  updatedByUserId: string;
}

export interface GrantResellerAdminInput {
  userId: string;
  resellerId: string;
  createdByUserId: string;
  permissions?: ResellerAdminPermissions;
}

export interface CreateResellerAdminInvitationInput {
  id: string;
  resellerId: string;
  brandId: string;
  contactEmail: string;
  permissions: ResellerAdminPermissions;
  expiresAtIso: string;
  createdByUserId: string;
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
  listPriceAmount?: number | null;
  listPriceCurrency?: "USD" | "CDF";
  billingPeriod?: CommercialPackageBillingPeriod;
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

export interface ResellerCommercialUsageRow {
  organizationId: string;
  organizationName: string;
  organizationStatus: "active" | "suspended";
  packageId: string;
  packageCode: string;
  packageName: string;
  subscriptionStatus: OrganizationSubscriptionStatus;
  subscriptionStartsAtIso: string | null;
  subscriptionEndsAtIso: string | null;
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
  getResellerAdminAssignment(
    userId: string,
    resellerId: string
  ): Promise<ResellerAdminAssignment | null>;
  listResellerAdmins(resellerId: string): Promise<ResellerAdminAssignment[]>;
  updateResellerAdminPermissions(input: {
    userId: string;
    resellerId: string;
    permissions: ResellerAdminPermissions;
  }): Promise<ResellerAdminAssignment>;
  revokeResellerAdmin(input: {
    userId: string;
    resellerId: string;
  }): Promise<void>;
  findAuthUserIdByEmail(email: string): Promise<string | null>;
  findAuthUserEmailById(userId: string): Promise<string | null>;
  createResellerAdminInvitation(
    input: CreateResellerAdminInvitationInput
  ): Promise<{ invitation: ResellerAdminInvitation; rawToken: string }>;
  listResellerAdminInvitations(resellerId: string): Promise<ResellerAdminInvitation[]>;
  getResellerAdminInvitationByTokenHash(
    tokenHash: string
  ): Promise<ResellerAdminInvitation | null>;
  revokeResellerAdminInvitation(
    id: string,
    expectedResellerId: string
  ): Promise<ResellerAdminInvitation>;
  acceptResellerAdminInvitation(input: {
    tokenHash: string;
    userId: string;
    expectedBrandId: string;
  }): Promise<ResellerAdminAssignment>;
  updateResellerProfile(input: UpdateResellerProfileInput): Promise<Reseller>;
  setResellerDefaultPackage(input: {
    resellerId: string;
    packageId: string;
  }): Promise<CommercialPackage>;
  updatePackage(input: UpdateCommercialPackageInput): Promise<CommercialPackageWithEntitlements>;
  assignCustomerPackage(input: AssignCustomerPackageInput): Promise<OrganizationSubscription>;
  getResellerCustomerDetail(
    resellerId: string,
    organizationId: string
  ): Promise<ResellerCustomerDetail | null>;
  getResellerDashboardStats(resellerId: string): Promise<ResellerDashboardStats>;
  getResellerCommercialReport(resellerId: string): Promise<ResellerCommercialReport>;
  listResellerAuditLogs(input: {
    resellerId: string;
    limit?: number;
    actionKey?: string | null;
  }): Promise<ResellerAuditLogRecord[]>;
  getResellerCustomerInvitationById(
    id: string,
    expectedResellerId: string
  ): Promise<ResellerCustomerInvitation | null>;
  refreshResellerCustomerInvitationToken(input: {
    id: string;
    expectedResellerId: string;
    expiresAtIso: string;
  }): Promise<{ invitation: ResellerCustomerInvitation; rawToken: string }>;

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
