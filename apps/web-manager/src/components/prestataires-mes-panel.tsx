"use client";

import { PendingButton } from "@/components/universal-loading-state";
import UiIcon from "@/components/ui-icon";
import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ServiceProviderCategory, ServiceProviderWithCategory } from "@hhousing/api-contracts";
import PrestatairesCreateModal from "./prestataires-create-modal";
import PrestatairesTrustBadge from "./prestataires-trust-badge";
import PrestatairesAssignModal from "./prestataires-assign-modal";
import CreateSuccessBanner from "./create-success-banner";
import {
  assignedIdsForProperty,
  type PrestatairesAssignment,
  type PrestatairesPropertyOption
} from "./prestataires-shared";

interface PrestatairesMesPanelProps {
  categories: ServiceProviderCategory[];
  orgProviders: ServiceProviderWithCategory[];
  assignments: PrestatairesAssignment[];
  properties: PrestatairesPropertyOption[];
  writable: boolean;
  initialPropertyId?: string;
}

export default function PrestatairesMesPanel({
  categories,
  orgProviders,
  assignments,
  properties,
  writable,
  initialPropertyId
}: PrestatairesMesPanelProps): React.ReactElement {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [propertyId, setPropertyId] = useState(
    initialPropertyId && properties.some((p) => p.id === initialPropertyId)
      ? initialPropertyId
      : ""
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [choosingFor, setChoosingFor] = useState<string | null>(null);

  const assignedIds = useMemo(
    () => assignedIdsForProperty(assignments, propertyId),
    [assignments, propertyId]
  );

  function syncPropertyId(nextId: string): void {
    setPropertyId(nextId);
    const params = new URLSearchParams(searchParams.toString());
    if (nextId) {
      params.set("propertyId", nextId);
    } else {
      params.delete("propertyId");
    }
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  const selectedProvider = orgProviders.find((provider) => provider.id === choosingFor);

  async function onDelete(providerId: string): Promise<void> {
    if (!confirm("Supprimer le prestataire ?")) {
      return;
    }
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/prestataires/${providerId}`, { method: "DELETE" });
      const result = (await response.json()) as { success?: boolean; error?: string };
      if (!response.ok || !result.success) {
        setError(result.error ?? "Suppression impossible");
        return;
      }
      setMessage("Prestataire supprimé.");
      router.refresh();
    } catch {
      setError("Erreur réseau");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <label className="block text-sm sm:min-w-55">
          <span className="mb-1 block text-slate-600 dark:text-slate-300">Bien cible pour l’affectation</span>
          <select
            value={propertyId}
            onChange={(event) => syncPropertyId(event.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-[#0d1526] dark:text-white"
          >
            <option value="">Choisir un bien…</option>
            {properties.map((property) => (
              <option key={property.id} value={property.id}>
                {property.name}
              </option>
            ))}
          </select>
        </label>
        {writable ? (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="hh-btn hh-btn-primary"
          >
            <UiIcon name="plus" /> Ajouter un prestataire
          </button>
        ) : null}
      </div>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}
      {message ? <CreateSuccessBanner message={message} /> : null}

      <div className="hh-table-frame overflow-x-auto">
        <table className="hh-table">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900/40">
            <tr>
              <th className="px-4 py-3">Prestataire</th>
              <th className="px-4 py-3">Catégorie</th>
              <th className="px-4 py-3">Téléphone</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {orgProviders.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center">
                  <p className="text-slate-500">Aucun prestataire privé.</p>
                  {writable ? (
                    <button
                      type="button"
                      onClick={() => setCreateOpen(true)}
                      className="hh-btn hh-btn-ghost hh-btn-sm mt-3"
                    >
                      <UiIcon name="plus" /> Ajouter un prestataire
                    </button>
                  ) : null}
                </td>
              </tr>
            ) : (
              orgProviders.map((provider) => {
                const already = Boolean(propertyId) && assignedIds.has(provider.id);
                return (
                  <tr key={provider.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#010a19] dark:text-white">{provider.name}</p>
                      <PrestatairesTrustBadge provider={provider} />
                    </td>
                    <td className="px-4 py-3">{provider.categoryName}</td>
                    <td className="px-4 py-3">{provider.phone}</td>
                    <td className="px-4 py-3 text-right space-x-3">
                      {already && <span className="text-xs text-slate-400">Déjà affecté</span>}
                      {writable ? (
                        <button
                          type="button"
                          disabled={pending || properties.length === 0}
                          onClick={() => setChoosingFor(provider.id)}
                          className="text-xs font-medium text-[#0063fe] hover:underline disabled:opacity-60"
                        >
                          Affecter à un bien
                        </button>
                      ) : null}
                      {writable ? (
                        <PendingButton pending={pending} shared
                          type="button"
                          onClick={() => void onDelete(provider.id)}
                          className="hh-btn hh-btn-ghost hh-btn-sm hh-btn-destructive"
                        >
                          <UiIcon name="trash-2" /> Supprimer le prestataire
                        </PendingButton>
                      ) : null}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <PrestatairesCreateModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        categories={categories}
      />

      {selectedProvider && (
        <PrestatairesAssignModal
          target={{ provider: selectedProvider, properties, initialPropertyId: propertyId }}
          assignments={assignments}
          onClose={() => setChoosingFor(null)}
          onAssigned={(targetPropertyId) => {
            setError(null);
            setMessage("Prestataire affecté au bien.");
            if (!propertyId) syncPropertyId(targetPropertyId);
          }}
        />
      )}
    </div>
  );
}
