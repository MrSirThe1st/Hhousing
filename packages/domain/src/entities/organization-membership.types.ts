export type UserRole = "tenant" | "operator" | "platform_admin";

export function isOperatorRole(role: string | null | undefined): boolean {
  return role === "operator";
}

export type MembershipStatus = "active" | "invited" | "inactive";

export interface MembershipCapabilities {
  canOwnProperties: boolean;
}

export interface OrganizationMembership {
  teamFullName?: string | null;
  teamPhone?: string | null;
  id: string;
  userId: string;
  organizationId: string;
  organizationName: string;
  role: UserRole;
  status: MembershipStatus;
  capabilities: MembershipCapabilities;
  createdAtIso: string;
}