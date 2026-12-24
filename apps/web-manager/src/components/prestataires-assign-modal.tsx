"use client";

import { PendingButton } from "@/components/universal-loading-state";
import UiIcon from "@/components/ui-icon";
import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ServiceProviderWithCategory } from "@hhousing/api-contracts";
import PrestatairesTrustBadge from "./prestataires-trust-badge";

import {
  assignedIdsForProperty,
  type PrestatairesAssignment,
  type PrestatairesPropertyOption
} from "./prestataires-shared";

type AssignTab = "catalogue" | "mine";

type AssignmentTarget =
  | {
      property: PrestatairesPropertyOption;
      platformProviders: ServiceProviderWithCategory[];
      orgProviders: ServiceProviderWithCategory[];
    }
  | {
      provider: ServiceProviderWithCategory;
      properties: PrestatairesPropertyOption[];
      initialPropertyId: string;
    };

interface PrestatairesAssignModalProps {
  target: AssignmentTarget;
  assignments: PrestatairesAssignment[];
  onClose: () => void;
  onAssigned: (propertyId: string) => void;
}

export default function PrestatairesAssignModal({
  target,
  assignments,
  onClose,
  onAssigned
}: PrestatairesAssignModalProps): React.ReactElement {
  const router = useRouter();
  const titleId = useId();
  const submitting = useRef(false);
  const [tab, setTab] = useState<AssignTab>("catalogue");
  const [selectedId, setSelectedId] = useState("");
  const assignedPropertyIds = new Set("provider" in target
    ? assignments.filter(({ serviceProviderId }) => serviceProviderId === target.provider.id).map(({ propertyId }) => propertyId)
    : []);
  const [selectedPropertyId, setSelectedPropertyId] = useState(() => {
    if ("property" in target || assignedPropertyIds.has(target.initialPropertyId)) return "";
    return target.properties.some(({ id }) => id === target.initialPropertyId) ? target.initialPropertyId : "";
  });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const propertyId = "property" in target ? target.property.id : selectedPropertyId;
  const serviceProviderId = "provider" in target ? target.provider.id : selectedId;
  const assignedIds = assignedIdsForProperty(assignments, propertyId);
  const alreadyAssigned = assignedIds.has(serviceProviderId);
  const list = "property" in target ? (tab === "catalogue" ? target.platformProviders : target.orgProviders) : [];

  function close(): void {
    if (!submitting.current) onClose();
  }

  async function onConfirm(): Promise<void> {
    if (submitting.current || !propertyId || !serviceProviderId || alreadyAssigned) return;

    submitting.current = true;
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/prestataires/assign", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ propertyId, serviceProviderId })
      });
      const result = (await response.json()) as { success?: boolean; error?: string };
      if (!response.ok || !result.success) {
        setError(result.error ?? "Affectation impossible");
        return;
      }
      onAssigned(propertyId);
      onClose();
      router.refresh();
    } catch {
      setError("Erreur réseau");
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      onClick={close}
      role="dialog"
      onKeyDown={(event) => { if (event.key === "Escape") close(); }}
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl dark:bg-[#0d1526]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 id={titleId} className="text-lg font-semibold text-[#010a19] dark:text-white">
              {"property" in target ? "Affecter un prestataire" : "Affecter à un bien"}
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              {"property" in target ? `Bien : ${target.property.name}` : `Prestataire : ${target.provider.name}`}
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            className="hh-btn hh-btn-ghost hh-btn-muted hh-btn-icon"
            disabled={pending}
            aria-label="Fermer" title="Fermer"
          >
            <UiIcon name="x" />
          </button>
        </div>

        {"property" in target && <div className="flex gap-1 border-b border-slate-200 px-5 dark:border-slate-800">
          {(
            [
              { id: "catalogue" as const, label: "Catalogue" },
              { id: "mine" as const, label: "Mes artisans" }
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={pending}
              onClick={() => {
                setTab(item.id);
                setSelectedId("");
                setError(null);
              }}
              className={`border-b-2 px-3 py-2.5 text-sm font-medium ${
                tab === item.id
                  ? "border-[#0063fe] text-[#0063fe]"
                  : "border-transparent text-slate-500 hover:text-[#010a19] dark:hover:text-white"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>}

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {error ? (
            <div role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          ) : null}

          {alreadyAssigned && <p role="status" className="mb-3 text-sm text-slate-500">Ce prestataire est déjà affecté à ce bien.</p>}
          {"provider" in target ? (
            <label className="block text-sm">
              <span className="mb-1 block">Bien</span>
              <select
                value={selectedPropertyId}
                onChange={(event) => {
                  setSelectedPropertyId(event.target.value);
                  setError(null);
                }}
                disabled={pending}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-[#0d1526] dark:text-white"
              >
                <option value="">Choisir un bien…</option>
                {target.properties.map((property) => {
                  const assigned = assignedPropertyIds.has(property.id);
                  return (
                    <option key={property.id} value={property.id} disabled={assigned}>
                      {property.name}{assigned ? " · Déjà affecté" : ""}
                    </option>
                  );
                })}
              </select>
            </label>
          ) : list.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              {tab === "catalogue"
                ? "Aucun prestataire plateforme pour le moment."
                : "Aucun prestataire privé. Créez-en un depuis Mes artisans."}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {list.map((provider) => {
                const already = assignedIds.has(provider.id);
                const selected = selectedId === provider.id;
                return (
                  <li key={provider.id}>
                    <button
                      type="button"
                      disabled={already || pending}
                      onClick={() => {
                        setSelectedId(provider.id);
                        setError(null);
                      }}
                      className={`flex w-full items-start justify-between gap-3 px-2 py-3 text-left transition ${
                        already
                          ? "cursor-not-allowed opacity-50"
                          : selected
                            ? "bg-[#0063fe]/8"
                            : "hover:bg-slate-50 dark:hover:bg-slate-900/40"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[#010a19] dark:text-white">{provider.name}</p>
                        <PrestatairesTrustBadge provider={provider} />
                        <p className="mt-1 text-xs text-slate-500">
                          {provider.categoryName} · {provider.phone}
                        </p>
                      </div>
                      {already ? (
                        <span className="shrink-0 text-xs text-slate-400">Déjà affecté</span>
                      ) : selected ? (
                        <span className="shrink-0 text-xs font-medium text-[#0063fe]">Sélectionné</span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-4 dark:border-slate-800">
          <button
            type="button"
            onClick={close}
            disabled={pending}
            className="hh-btn hh-btn-outline"
          >
            Annuler
          </button>
          <PendingButton pending={pending}
            type="button"
            onClick={() => void onConfirm()}
            disabled={pending || !propertyId || !serviceProviderId || alreadyAssigned}
            className="hh-btn hh-btn-primary"
          >
            Confirmer l’affectation
          </PendingButton>
        </div>
      </div>

    </div>
  );
}
