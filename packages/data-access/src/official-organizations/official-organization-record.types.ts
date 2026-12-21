import type { Organization, OrganizationVerificationStatus } from "@hhousing/domain";

export interface OfficialOrganizationRepository {
  designatePlatformPrincipal(userId: string): Promise<Organization>;
  designateResellerPrincipal(resellerId: string, userId: string): Promise<Organization>;
  transferPlatformPrincipal(nextUserId: string): Promise<void>;
  transferResellerPrincipal(resellerId: string, nextUserId: string): Promise<void>;
  isPlatformPrincipal(userId: string): Promise<boolean>;
  isResellerPrincipal(resellerId: string, userId: string): Promise<boolean>;
  getPlatformOperatingOrganization(): Promise<Organization | null>;
  getResellerOperatingOrganization(resellerId: string): Promise<Organization | null>;
  setOrganizationVerificationStatus(
    organizationId: string,
    status: OrganizationVerificationStatus
  ): Promise<Organization | null>;
  countActivePlatformAdmins(): Promise<number>;
  countActiveResellerAdmins(resellerId: string): Promise<number>;
}
