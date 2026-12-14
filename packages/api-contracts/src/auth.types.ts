import type {
  MembershipCapabilities,
  OrganizationMembership,
  UserRole
} from "@hhousing/domain";

export type { MembershipCapabilities, OrganizationMembership, UserRole } from "@hhousing/domain";

type AuthSessionBase = {
  userId: string;
  capabilities: MembershipCapabilities;
  memberships: OrganizationMembership[];
};

/** Platform admin: cross-org SaaS ops, no organization context. */
export type PlatformAdminAuthSession = AuthSessionBase & {
  role: "platform_admin";
  organizationId: null;
};

/**
 * Reseller admin: partner commercial console, no organization membership.
 * Parallel to platform_admin — not stored in organization_memberships.
 */
export type ResellerAdminAuthSession = AuthSessionBase & {
  role: "reseller_admin";
  organizationId: null;
  resellerId: string;
  brandId: string;
};

/** Catalogue seeker: marketplace profile, no organization required. */
export type MarketplaceAuthSession = AuthSessionBase & {
  role: "marketplace_user";
  organizationId: null;
};

/** Tenant or operator: always scoped to an organization membership. */
export type MembershipAuthSession = AuthSessionBase & {
  role: Exclude<UserRole, "platform_admin">;
  organizationId: string;
};

export type AuthSession =
  | PlatformAdminAuthSession
  | ResellerAdminAuthSession
  | MembershipAuthSession
  | MarketplaceAuthSession;
