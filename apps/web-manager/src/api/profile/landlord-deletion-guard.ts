/**
 * Temporary fail-closed gate. A landlord must not reach the organization wipe.
 * The applications table name is intentionally left unchanged.
 */
export function landlordAccountDeletionDecision(landlordOrganizationCount: number): "refuse" | "continue" {
  return landlordOrganizationCount > 0 ? "refuse" : "continue";
}
