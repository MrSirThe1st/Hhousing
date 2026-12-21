import {
  subscriptionAllowsOperatorAccess,
  type Organization,
  type OrganizationMembership,
  type OrganizationSubscription
} from "@hhousing/domain";

export type BrandMembershipSelectionInput = {
  memberships: OrganizationMembership[];
  organizationsById: ReadonlyMap<string, Organization | null>;
  /** Fail closed when brand cannot be resolved: pass the unresolved sentinel, never skip. */
  requestBrandId: string | null;
  selectedOrganizationId: string | null;
  subscriptionsByOrgId: ReadonlyMap<string, OrganizationSubscription | null>;
};

export type BrandMembershipSelectionResult = {
  usable: OrganizationMembership[];
  primary: OrganizationMembership | null;
  rejectedSelectedCookie: boolean;
};

function organizationMatchesRequestBrand(
  organization: Organization | null | undefined,
  requestBrandId: string | null
): boolean {
  if (requestBrandId == null || requestBrandId === "") {
    return false;
  }
  if (!organization) {
    return false;
  }
  if (organization.brandId == null || organization.brandId === "") {
    // Pre-0080 rows without brand_id: only allowable when request brand is Haraka seed.
    return requestBrandId === "brand_haraka";
  }
  return organization.brandId === requestBrandId;
}

function organizationUsableForOperatorSession(
  organization: Organization | null | undefined,
  subscription: OrganizationSubscription | null | undefined
): boolean {
  if (!organization) {
    // Suspended check skipped when org cannot be loaded — keep legacy behavior.
    return true;
  }
  if (organization.status === "suspended") {
    return false;
  }
  if (organization.orgKind === "platform_operating") {
    return true;
  }
  if (organization.resellerId != null && organization.resellerId !== "") {
    // Fail closed: reseller orgs require an explicit subscription row.
    // Do not treat missing subscription as Haraka-direct (null → allow).
    if (!subscription) {
      return false;
    }
    return subscriptionAllowsOperatorAccess(subscription.status);
  }
  // Haraka-direct: no reseller subscription row required.
  return true;
}

/**
 * Filter memberships to the request brand, enforce subscription for reseller orgs,
 * and pick the selected cookie org when valid (else first usable). Forged cookies
 * are rejected without authorizing that org.
 */
export function selectBrandScopedMembership(
  input: BrandMembershipSelectionInput
): BrandMembershipSelectionResult {
  const usable: OrganizationMembership[] = [];

  for (const membership of input.memberships) {
    if (membership.role !== "operator") {
      continue;
    }
    if (membership.status !== "active") {
      continue;
    }
    const organization = input.organizationsById.get(membership.organizationId);
    if (!organizationMatchesRequestBrand(organization, input.requestBrandId)) {
      continue;
    }
    const subscription = input.subscriptionsByOrgId.get(membership.organizationId);
    if (!organizationUsableForOperatorSession(organization, subscription)) {
      continue;
    }
    usable.push(membership);
  }

  if (usable.length === 0) {
    return { usable, primary: null, rejectedSelectedCookie: false };
  }

  const selected = input.selectedOrganizationId?.trim() || null;
  if (selected) {
    const matched = usable.find((m) => m.organizationId === selected);
    if (matched) {
      return { usable, primary: matched, rejectedSelectedCookie: false };
    }
    return {
      usable,
      primary: usable[0] ?? null,
      rejectedSelectedCookie: true
    };
  }

  return { usable, primary: usable[0] ?? null, rejectedSelectedCookie: false };
}
