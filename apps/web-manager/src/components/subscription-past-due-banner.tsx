type SubscriptionPastDueBannerProps = {
  brandDisplayName: string;
  supportEmail?: string | null;
};

/**
 * Soft commercial past_due banner for reseller subscriptions.
 * Access remains open; copy is brand-aware (French-first).
 */
export default function SubscriptionPastDueBanner({
  brandDisplayName,
  supportEmail
}: SubscriptionPastDueBannerProps): React.ReactElement {
  return (
    <div className="border-b border-amber-200 bg-amber-50 px-4 py-3 md:px-6 dark:border-amber-900/40 dark:bg-amber-950/30">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
            Abonnement en retard de paiement — {brandDisplayName}
          </p>
          <p className="text-xs text-amber-900/90 dark:text-amber-200/90">
            Votre accès reste ouvert. Régularisez auprès de votre partenaire pour éviter une
            suspension.
            {supportEmail ? (
              <>
                {" "}
                Support :{" "}
                <a
                  href={`mailto:${supportEmail}?subject=${encodeURIComponent(`Abonnement — ${brandDisplayName}`)}`}
                  className="font-medium underline underline-offset-2"
                >
                  {supportEmail}
                </a>
              </>
            ) : null}
          </p>
        </div>
      </div>
    </div>
  );
}
