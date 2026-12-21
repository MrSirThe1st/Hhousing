export default function OrganizationVerificationBadge({
  verified
}: {
  verified: boolean;
}): React.ReactElement | null {
  if (!verified) {
    return null;
  }

  return (
    <span
      className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-sky-500 text-[10px] font-bold text-white"
      title="Organisation vérifiée par Haraka. Cette vérification n'accorde aucun droit supplémentaire."
      aria-label="Organisation vérifiée"
    >
      ✓
    </span>
  );
}
