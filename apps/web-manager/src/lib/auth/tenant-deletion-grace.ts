import type { Tenant } from "@hhousing/domain";

export const ACCOUNT_DELETION_GRACE_DAYS = 30;

export function withinDeletionGracePeriod(tenant: Tenant): boolean {
  if (tenant.accountStatus !== "pending_deletion" || !tenant.deletionRequestedAtIso) {
    return false;
  }
  const elapsed = Date.now() - Date.parse(tenant.deletionRequestedAtIso);
  return elapsed >= 0 && elapsed < ACCOUNT_DELETION_GRACE_DAYS * 86_400_000;
}
