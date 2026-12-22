"use client";

import { PendingButton } from "@/components/universal-loading-state";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function AdminOrganizationVerificationForm({
  organizationId,
  verificationStatus
}: {
  organizationId: string;
  verificationStatus: "unverified" | "verified";
}): React.ReactElement {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nextStatus = verificationStatus === "verified" ? "unverified" : "verified";

  async function onSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/organizations/${organizationId}/verification`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ verificationStatus: nextStatus })
      });
      const payload = (await response.json()) as { success?: boolean; error?: string };
      if (!response.ok || !payload.success) {
        setError(payload.error ?? "Échec de la mise à jour");
        return;
      }
      router.refresh();
    } catch {
      setError("Erreur réseau");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="hh-card">
      <h3 className="text-base font-semibold text-[#010a19] dark:text-white">Vérification</h3>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
        La vérification est contrôlée par la plateforme. Elle n&apos;accorde aucun droit, entitlement ou privilège d&apos;administration.
      </p>
      <form className="mt-4" onSubmit={(event) => void onSubmit(event)}>
        <PendingButton pending={pending}
          type="submit"
          className="hh-btn hh-btn-primary hh-btn-admin"
        >
          {nextStatus === "verified" ? "Marquer comme vérifiée" : "Retirer la vérification"}
        </PendingButton>
        {error ? <p role="alert" className="mt-2 text-sm text-red-600">{error}</p> : null}
      </form>
    </section>
  );
}
