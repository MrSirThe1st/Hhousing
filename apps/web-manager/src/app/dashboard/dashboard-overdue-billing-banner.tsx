import { createBrandResellerRepositoryFromEnv, createPlatformBillingRepositoryFromEnv } from "@hhousing/data-access";
import { subscriptionShowsPastDueBanner } from "@hhousing/domain";
import { isOfficialOrganizationKind, type Organization } from "@hhousing/domain";
import SaasBillingOverdueBanner from "../../components/saas-billing-overdue-banner";
import SubscriptionPastDueBanner from "../../components/subscription-past-due-banner";
import { getRequestBrandResolution } from "../../lib/brand/resolve-request-brand";

/**
 * Deferred layout slot — must not block first paint of dashboard children.
 * Haraka SaaS overdue banner is hidden for reseller orgs (resellerId set).
 * Reseller past_due shows a soft brand-aware commercial banner instead.
 */
export default async function DashboardOverdueBillingBanner({
  organizationId,
  organization,
  enabled,
  billingWritable
}: {
  organizationId: string;
  organization: Organization | null;
  enabled: boolean;
  billingWritable: boolean;
}): Promise<React.ReactElement | null> {
  if (!enabled) {
    return null;
  }

  if (isOfficialOrganizationKind(organization?.orgKind)) {
    return null;
  }

  const isResellerOrg = Boolean(organization?.resellerId);

  if (isResellerOrg) {
    try {
      const brandRepo = createBrandResellerRepositoryFromEnv(process.env);
      const subscription = await brandRepo.getOrganizationSubscription(organizationId);
      if (!subscriptionShowsPastDueBanner(subscription?.status)) {
        return null;
      }

      const brandResolution = await getRequestBrandResolution();
      const displayName = brandResolution.success
        ? brandResolution.brand.displayName
        : "votre plateforme";
      const supportEmail = brandResolution.success
        ? brandResolution.brand.supportEmail
        : null;

      return (
        <SubscriptionPastDueBanner
          brandDisplayName={displayName}
          supportEmail={supportEmail}
        />
      );
    } catch {
      return null;
    }
  }

  try {
    const billingRepo = createPlatformBillingRepositoryFromEnv(process.env);
    const overdueInvoice = await billingRepo.getOpenOverdueInvoiceForOrganization(organizationId);
    if (!overdueInvoice) {
      return null;
    }

    return <SaasBillingOverdueBanner invoice={overdueInvoice} billingWritable={billingWritable} />;
  } catch {
    return null;
  }
}
