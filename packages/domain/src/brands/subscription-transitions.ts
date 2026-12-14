import type { OrganizationSubscriptionStatus } from "../entities/brand.types";

/**
 * Authorized commercial subscription transitions for reseller admins.
 * Platform admins may also apply these when fulfilling provisioning.
 * Technical organizations.status is never changed here.
 */
const RESELLER_ALLOWED_TRANSITIONS: Record<
  OrganizationSubscriptionStatus,
  ReadonlyArray<OrganizationSubscriptionStatus>
> = {
  pending_activation: ["cancelled"],
  active: ["past_due", "suspended", "cancelled"],
  past_due: ["active", "suspended", "cancelled"],
  suspended: ["active", "past_due", "cancelled"],
  cancelled: []
};

/** Platform may activate from pending_activation after technical provision. */
const PLATFORM_EXTRA_TRANSITIONS: Partial<
  Record<OrganizationSubscriptionStatus, ReadonlyArray<OrganizationSubscriptionStatus>>
> = {
  pending_activation: ["active", "cancelled"]
};

export function canTransitionSubscriptionStatus(input: {
  from: OrganizationSubscriptionStatus;
  to: OrganizationSubscriptionStatus;
  actor: "reseller_admin" | "platform_admin";
}): boolean {
  if (input.from === input.to) {
    return true;
  }

  const base = RESELLER_ALLOWED_TRANSITIONS[input.from] ?? [];
  if (base.includes(input.to)) {
    return true;
  }

  if (input.actor === "platform_admin") {
    const extra = PLATFORM_EXTRA_TRANSITIONS[input.from] ?? [];
    return extra.includes(input.to);
  }

  return false;
}
