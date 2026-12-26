import type { OrganizationSubscriptionStatus } from "@hhousing/domain";

export function subscriptionLabel(status: string): string {
  switch (status) {
    case "active":
      return "Actif";
    case "past_due":
      return "En retard";
    case "suspended":
      return "Suspendu";
    case "cancelled":
      return "Annulé";
    case "pending_activation":
      return "En attente d’activation";
    default:
      return status;
  }
}

export function subscriptionTone(
  status: OrganizationSubscriptionStatus | string
): "positive" | "pending" | "negative" | "neutral" {
  if (status === "active") return "positive";
  if (status === "pending_activation" || status === "past_due") return "pending";
  if (status === "suspended") return "negative";
  return "neutral";
}

export function resellerAuditLabel(actionKey: string): string {
  switch (actionKey) {
    case "reseller.package.create":
      return "Offre créée";
    case "reseller.package.update":
      return "Offre mise à jour";
    case "reseller.package.entitlements_update":
      return "Modules d’offre mis à jour";
    case "reseller.provisioning.create":
      return "Demande de provisionnement créée";
    case "reseller.subscription.status":
      return "Statut d’abonnement modifié";
    case "reseller.subscription.package":
      return "Offre client modifiée";
    case "reseller.invitation.create":
      return "Invitation client créée";
    case "reseller.invitation.resend":
      return "Invitation client renvoyée";
    case "reseller.invitation.revoke":
      return "Invitation client révoquée";
    case "reseller.admin.invite":
      return "Administrateur invité";
    case "reseller.admin.accept":
      return "Invitation administrateur acceptée";
    case "reseller.admin.permissions":
      return "Permissions administrateur mises à jour";
    case "reseller.admin.revoke":
      return "Administrateur révoqué";
    case "reseller.admin.invite_revoke":
      return "Invitation administrateur révoquée";
    case "reseller.settings.update":
      return "Paramètres mis à jour";
    default:
      return actionKey;
  }
}
