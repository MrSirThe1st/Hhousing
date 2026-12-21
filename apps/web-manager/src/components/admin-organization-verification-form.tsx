"use client";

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
    <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0d1526]">
      <h3 className="text-base font-semibold text-[#010a19] dark:text-white">Vérification</h3>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
        La vérification est contrôlée par la plateforme. Elle n&apos;accorde aucun droit, entitlement ou privilège d&apos;administration.
      </p>
      <form className="mt-4" onSubmit={(event) => void onSubmit(event)}>
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-[#010a19] px-4 py-2 text-sm font-medium text-white disabled:opacity-60 dark:bg-white dark:text-[#010a19]"
        >
          {nextStatus === "verified" ? "Marquer comme vérifiée" : "Retirer la vérification"}
        </button>
        {error ? <p className="mt-2 text-sm text-red-600">{error}</p> : null}
      </form>
    </section>
  );
}
