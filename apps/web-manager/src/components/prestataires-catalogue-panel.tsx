"use client";

import UiIcon from "@/components/ui-icon";
import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ServiceProviderWithCategory } from "@hhousing/api-contracts";
import PrestatairesTrustBadge from "./prestataires-trust-badge";
import PrestatairesAssignModal from "./prestataires-assign-modal";
import CreateSuccessBanner from "./create-success-banner";
import {
  assignedIdsForProperty,
  type PrestatairesAssignment,
  type PrestatairesPropertyOption
} from "./prestataires-shared";

interface PrestatairesCataloguePanelProps {
  platformProviders: ServiceProviderWithCategory[];
  assignments: PrestatairesAssignment[];
  properties: PrestatairesPropertyOption[];
  writable: boolean;
  initialPropertyId?: string;
}

export default function PrestatairesCataloguePanel({
  platformProviders,
  assignments,
  properties,
  writable,
  initialPropertyId
}: PrestatairesCataloguePanelProps): React.ReactElement {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [propertyId, setPropertyId] = useState(
    initialPropertyId && properties.some((p) => p.id === initialPropertyId)
      ? initialPropertyId
      : ""
  );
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

  const selectedProvider = platformProviders.find((provider) => provider.id === choosingFor);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <p className="text-sm text-slate-500">
          Annuaire des prestataires vérifiés par la plateforme.
        </p>
        <label className="block text-sm sm:min-w-55">
          <span className="mb-1 block text-slate-600 dark:text-slate-300">Bien cible</span>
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
      </div>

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
            {platformProviders.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-slate-500">
                  Aucun prestataire plateforme pour le moment.
                </td>
              </tr>
            ) : (
              platformProviders.map((provider) => {
                const already = Boolean(propertyId) && assignedIds.has(provider.id);
                return (
                  <tr key={provider.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#010a19] dark:text-white">{provider.name}</p>
                      <PrestatairesTrustBadge provider={provider} />
                    </td>
                    <td className="px-4 py-3">{provider.categoryName}</td>
                    <td className="px-4 py-3">{provider.phone}</td>
                    <td className="px-4 py-3 text-right">
                      {already && <span className="mr-2 text-xs text-slate-400">Déjà affecté</span>}
                      {!writable ? null : (
                        <button
                          type="button"
                          disabled={properties.length === 0}
                          onClick={() => setChoosingFor(provider.id)}
                          className="hh-btn hh-btn-ghost hh-btn-sm"
                        >
                          <UiIcon name="plus" /> Affecter à un bien
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {selectedProvider && (
        <PrestatairesAssignModal
          target={{ provider: selectedProvider, properties, initialPropertyId: propertyId }}
          assignments={assignments}
          onClose={() => setChoosingFor(null)}
          onAssigned={(targetPropertyId) => {
            setMessage("Prestataire affecté au bien.");
            if (!propertyId) syncPropertyId(targetPropertyId);
          }}
        />
      )}
    </div>
  );
}
