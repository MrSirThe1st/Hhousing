"use client";

import { StandardSelect } from "@/components/standard-select";
import { PendingButton } from "@/components/universal-loading-state";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function ResellerCustomerPackageForm({
  organizationId,
  currentPackageId,
  packages
}: {
  organizationId: string;
  currentPackageId: string;
  packages: Array<{ id: string; name: string }>;
}): React.ReactElement {
  const router = useRouter();
  const [packageId, setPackageId] = useState(currentPackageId);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    if (!window.confirm("Confirmer le changement d’offre pour ce client ?")) {
      return;
    }
    setPending(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/reseller/customers/${encodeURIComponent(organizationId)}/package`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ packageId })
        }
      );
      const body = (await response.json()) as { success: boolean; error?: string };
      if (!response.ok || !body.success) {
        setError(body.error ?? "Changement d’offre impossible");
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
    <form onSubmit={(event) => void onSubmit(event)} className="flex flex-wrap items-end gap-3">
      <label className="text-sm">
        Offre assignée
        <StandardSelect
          value={packageId}
          onChange={(event) => setPackageId(event.target.value)}
          className="mt-1 block rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0d1526]"
        >
          {packages.map((pkg) => (
            <option key={pkg.id} value={pkg.id}>{pkg.name}</option>
          ))}
        </StandardSelect>
      </label>
      <PendingButton pending={pending} type="submit" className="hh-btn hh-btn-primary">
        Mettre à jour l’offre
      </PendingButton>
      {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
    </form>
  );
}
