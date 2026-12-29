export type TeamMemberInvitationRole = "operator";

export interface TeamMemberInvitation {
  fullName?: string | null;
  phone?: string | null;
  functionCodes?: string[];
  id: string;
  organizationId: string;
  organizationName: string;
  email: string;
  role: TeamMemberInvitationRole;
  canOwnProperties: boolean;
  expiresAtIso: string;
  usedAtIso: string | null;
  revokedAtIso: string | null;
  createdAtIso: string;
}