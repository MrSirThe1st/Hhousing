"use client";

import { StandardSelect } from "@/components/standard-select";

import UniversalLoadingState from "@/components/universal-loading-state";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { OrganizationSubscriptionStatus } from "@hhousing/domain";

const OPTIONS: Array<{ value: OrganizationSubscriptionStatus; label: string }> = [
  { value: "active", label: "Active" },
  { value: "past_due", label: "En retard" },
  { value: "suspended", label: "Suspendue" },
  { value: "cancelled", label: "Annulée" }
];

export function ResellerCustomerSubscriptionControls({
  organizationId,
  currentStatus
}: {
  organizationId: string;
  currentStatus: OrganizationSubscriptionStatus;
}): React.ReactElement {
  const router = useRouter();
  const [status, setStatus] = useState(currentStatus);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onChange(next: OrganizationSubscriptionStatus): Promise<void> {
    if (next === status) {
      return;
    }
    if (
      (next === "suspended" || next === "cancelled")
      && !window.confirm(
        next === "cancelled"
          ? "Confirmer l’annulation de cet abonnement ?"
          : "Confirmer la suspension de cet abonnement ?"
      )
    ) {
      return;
    }
    setPending(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/reseller/customers/${encodeURIComponent(organizationId)}/subscription`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ status: next })
        }
      );
      const body = (await response.json()) as {
        success: boolean;
        error?: string;
        data?: { status: OrganizationSubscriptionStatus };
      };
      if (!response.ok || !body.success) {
        setError(body.error ?? "Échec de la mise à jour");
        return;
      }
      setStatus(body.data?.status ?? next);
      router.refresh();
    } catch {
      setError("Erreur réseau");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="relative space-y-1">
      <StandardSelect
        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-[#0d1526] dark:text-white"
        value={status}
        disabled={pending || status === "pending_activation"}
        onChange={(event) => {
          void onChange(event.target.value as OrganizationSubscriptionStatus);
        }}
      >
        {status === "pending_activation" ? (
          <option value="pending_activation">En attente</option>
        ) : null}
        {OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </StandardSelect>
      {pending && <UniversalLoadingState size="compact" scope="inline" className="absolute inset-y-0 right-7" />}
      {error ? <p role="alert" className="text-xs text-red-600">{error}</p> : null}
    </div>
  );
}
