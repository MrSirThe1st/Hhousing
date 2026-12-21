/**
 * Fail-closed gate for Auth account deletion.
 * Principals and administrator assignments must be transferred or revoked first.
 */
export function accountDeletionDecision(input: {
  principalOrganizationCount: number;
  isPlatformAdmin: boolean;
  isResellerAdmin: boolean;
}): "refuse" | "continue" {
  if (
    input.principalOrganizationCount > 0
    || input.isPlatformAdmin
    || input.isResellerAdmin
  ) {
    return "refuse";
  }
  return "continue";
}

export function accountDeletionRefusalMessage(input: {
  principalOrganizationCount: number;
  isPlatformAdmin: boolean;
  isResellerAdmin: boolean;
}): string {
  if (input.principalOrganizationCount > 0) {
    return "Transférez d'abord la propriété de l'organisation. Un principal ne peut pas supprimer son compte.";
  }
  if (input.isPlatformAdmin || input.isResellerAdmin) {
    return "Révoquez d'abord l'affectation d'administration. Un administrateur plateforme ou revendeur ne peut pas supprimer son compte.";
  }
  return "La suppression du compte n'est pas disponible.";
}
