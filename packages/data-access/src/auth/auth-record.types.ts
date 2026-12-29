import type { Organization, OrganizationMembership, TeamMemberInvitation, TeamMemberInvitationRole, UserRole } from "@hhousing/domain";

export interface CreateOperatorAccountRecordInput {
  organizationId: string;
  organizationName: string;
  platformExperience: "entreprise" | "individual";
  membershipId: string;
  userId: string;
  role: UserRole;
  canOwnProperties: boolean;
}

export interface CreateOperatorAccountRecordOutput {
  organization: Organization;
  membership: OrganizationMembership;
}

export interface CreateOrganizationMembershipRecordInput {
  id: string;
  organizationId: string;
  userId: string;
  role: UserRole;
  status: "active" | "invited" | "inactive";
  canOwnProperties: boolean;
}

export interface CreateTeamMemberInvitationRecordInput {
  fullName?: string | null;
  phone?: string | null;
  functionCodes?: string[];
  id: string;
  organizationId: string;
  email: string;
  role: TeamMemberInvitationRole;
  canOwnProperties: boolean;
  tokenHash: string;
  expiresAtIso: string;
  createdByUserId: string;
}

export interface TeamMemberInvitationPreviewRecord {
  fullName?: string | null;
  invitationId: string;
  organizationId: string;
  organizationName: string;
  email: string;
  role: TeamMemberInvitationRole;
  canOwnProperties: boolean;
  expiresAtIso: string;
}

export interface AuthRepository {
  listMembershipsByUserId(userId: string): Promise<OrganizationMembership[]>;
  listMembershipsByOrganization(organizationId: string): Promise<OrganizationMembership[]>;
  getMembershipByUserAndOrg(userId: string, organizationId: string): Promise<OrganizationMembership | null>;
  getMembershipById(membershipId: string): Promise<OrganizationMembership | null>;
  createOrganizationMembership(input: CreateOrganizationMembershipRecordInput): Promise<OrganizationMembership>;
  updateMembershipStatus(
    userId: string,
    organizationId: string,
    status: "active" | "invited" | "inactive"
  ): Promise<OrganizationMembership | null>;
  deleteMembershipsByUserId(userId: string): Promise<number>;
  deleteTenantMembershipsByUserId(userId: string): Promise<number>;
  deleteTenantMembership(userId: string, organizationId: string): Promise<number>;
  listTeamMemberInvitationsByOrganization(organizationId: string): Promise<TeamMemberInvitation[]>;
  revokeActiveTeamMemberInvitations(email: string, organizationId: string): Promise<void>;
  createTeamMemberInvitation(input: CreateTeamMemberInvitationRecordInput): Promise<TeamMemberInvitation>;
  getTeamMemberInvitationPreviewByTokenHash(tokenHash: string, brandId: string): Promise<TeamMemberInvitationPreviewRecord | null>;
  acceptTeamInvitation(input: {
    tokenHash: string;
    brandId: string;
    organizationId: string;
    email: string;
    resolveUserId: () => Promise<string>;
    membershipId: string;
  }): Promise<{ userId: string; membershipId: string } | null>;
  createOperatorAccount(
    input: CreateOperatorAccountRecordInput
  ): Promise<CreateOperatorAccountRecordOutput>;
}