"use client";

import UniversalLoadingState, { PendingButton } from "@/components/universal-loading-state";
import UiIcon from "@/components/ui-icon";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ServiceProviderAdminListItem } from "@hhousing/data-access";

interface AdminServiceProviderDetailActionsProps {
  provider: ServiceProviderAdminListItem;
}

export default function AdminServiceProviderDetailActions({
  provider
}: AdminServiceProviderDetailActionsProps): React.ReactElement {
  const router = useRouter();
  const [switchPending, setSwitchPending] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isVerified, setIsVerified] = useState(provider.isVerified);
  const [status, setStatus] = useState(provider.status);

  async function patchVerified(next: boolean): Promise<void> {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/service-providers/${provider.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ isVerified: next })
      });
      const result = (await response.json()) as { success?: boolean; error?: string };
      if (!response.ok || !result.success) {
        setError(result.error ?? "Échec de la mise à jour");
        return;
      }
      setIsVerified(next);
      router.refresh();
    } catch {
      setError("Erreur réseau");
    } finally {
      setPending(false);
    }
  }

  async function patchStatus(next: "active" | "suspended"): Promise<void> {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/service-providers/${provider.id}/status`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: next })
      });
      const result = (await response.json()) as { success?: boolean; error?: string };
      if (!response.ok || !result.success) {
        setError(result.error ?? "Échec du changement de statut");
        return;
      }
      setStatus(next);
      router.refresh();
    } catch {
      setError("Erreur réseau");
    } finally {
      setPending(false);
    }
  }

  async function onPromote(): Promise<void> {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/service-providers/${provider.id}/promote`, {
        method: "POST"
      });
      const result = (await response.json()) as { success?: boolean; error?: string };
      if (!response.ok || !result.success) {
        setError(result.error ?? "Échec de la promotion");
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
    <div className="space-y-4">
      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      <section className="hh-card relative">
        {switchPending && <UniversalLoadingState size="compact" minHeightClassName="min-h-0" className="absolute right-4 top-4" />}
        <h3 className="text-base font-semibold text-[#010a19] dark:text-white">Statut</h3>
        <div className="mt-4 space-y-4">
          <label className="flex items-center justify-between gap-3 text-sm">
            <span className="text-slate-600 dark:text-slate-300">Vérifié par la plateforme</span>
            <input
              type="checkbox"
              checked={isVerified}
              disabled={pending}
              onChange={event => {
                setSwitchPending(true);
                void patchVerified(event.target.checked).finally(() => setSwitchPending(false));
              }}
            />
          </label>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span className="text-slate-600 dark:text-slate-300">
              {status === "active" ? "Actif" : "Suspendu"}
            </span>
            <input
              type="checkbox"
              checked={status === "active"}
              disabled={pending}
              onChange={event => {
                setSwitchPending(true);
                void patchStatus(event.target.checked ? "active" : "suspended").finally(() => setSwitchPending(false));
              }}
            />
          </label>
        </div>
      </section>

      <section className="hh-card flex flex-wrap gap-2">
        <Link
          href={`/admin/service-providers/${provider.id}/edit`}
          className="hh-btn hh-btn-primary hh-btn-admin"
        >
          <UiIcon name="pencil" /> Modifier
        </Link>
        {provider.organizationId !== null ? (
          <PendingButton pending={pending} shared
            type="button"
            onClick={() => void onPromote()}
            className="hh-btn hh-btn-primary"
          >
            Promouvoir vers plateforme
          </PendingButton>
        ) : null}
        {status === "active" ? (
          <PendingButton pending={pending} shared
            type="button"
            onClick={() => void patchStatus("suspended")}
            className="hh-btn hh-btn-primary hh-btn-danger"
          >
            Suspendre
          </PendingButton>
        ) : (
          <PendingButton pending={pending} shared
            type="button"
            onClick={() => void patchStatus("active")}
            className="hh-btn hh-btn-primary hh-btn-success"
          >
            Réactiver
          </PendingButton>
        )}
      </section>

    </div>
  );
}
