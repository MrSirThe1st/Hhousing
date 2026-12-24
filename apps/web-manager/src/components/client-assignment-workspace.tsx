"use client";

import { SearchableSelect } from "@/components/searchable-select";

import { requestFailed } from "@/components/request-feedback";
import { PendingButton } from "@/components/universal-loading-state";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Property } from "@hhousing/domain";
import { patchWithAuth } from "../lib/api-client";

type PropertyAssignmentItem = {
  id: string;
  name: string;
  city: string;
  unitCount: number;
  occupiedUnitCount: number;
};

interface ClientAssignmentWorkspaceProps {
  clientId: string;
  assignableProperties: PropertyAssignmentItem[];
  assignedProperties: PropertyAssignmentItem[];
}

export default function ClientAssignmentWorkspace({
  clientId,
  assignableProperties,
  assignedProperties
}: ClientAssignmentWorkspaceProps): React.ReactElement {
  const router = useRouter();
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>("");
  const [busyPropertyId, setBusyPropertyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleAssign(propertyId: string): Promise<void> {
    setBusyPropertyId(propertyId);
    setMessage(null);
    setError(null);

    const result = await patchWithAuth<Property>(`/api/properties/${propertyId}/client`, {
      clientId
    }).catch(requestFailed);

    if (!result.success) {
      setError(result.error);
      setBusyPropertyId(null);
      return;
    }

    setMessage("Bien affecte au proprietaire.");
    setSelectedPropertyId("");
    setBusyPropertyId(null);
    router.refresh();
  }

  async function handleUnassign(propertyId: string): Promise<void> {
    setBusyPropertyId(propertyId);
    setMessage(null);
    setError(null);

    const result = await patchWithAuth<Property>(`/api/properties/${propertyId}/client`, {
      clientId: null
    }).catch(requestFailed);

    if (!result.success) {
      setError(result.error);
      setBusyPropertyId(null);
      return;
    }

    setMessage("Bien retire du proprietaire.");
    setBusyPropertyId(null);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {message ? (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {message}
        </div>
      ) : null}
      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      <section className="hh-card">
        <h2 className="text-lg font-semibold text-[#010a19]">Affecter un bien a ce client</h2>
        {assignableProperties.length === 0 ? (
          <p className="mt-4 text-sm text-gray-500">Aucun bien disponible a affecter.</p>
        ) : (
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="block min-w-[320px] flex-1 text-sm text-gray-600">
              <span className="mb-1.5 block font-medium text-gray-700">Bien a affecter</span>
              <SearchableSelect
                label="Bien"
                value={selectedPropertyId}
                disabled={busyPropertyId !== null}
                className="w-full"
                placeholder={"Selectionner un bien"}
                onChange={(choice) => setSelectedPropertyId(choice)}
                options={[
                  { value: "", label: "Selectionner un bien" },
                  ...assignableProperties.map((property) => ({ value: property.id, label: property.name, description: `${property.city} · ${property.unitCount} logement(s)` }))
                ]}
              />
            </label>

            <PendingButton pending={busyPropertyId !== null} shared
              type="button"
              onClick={() => {
                if (selectedPropertyId.length > 0) {
                  void handleAssign(selectedPropertyId);
                }
              }}
              disabled={selectedPropertyId.length === 0 || busyPropertyId !== null}
              className="hh-btn hh-btn-primary"
            >
              Affecter
            </PendingButton>
          </div>
        )}
      </section>

      <section className="hh-card">
        <h2 className="text-lg font-semibold text-[#010a19]">Biens deja rattaches</h2>
        <p className="mt-1 text-sm text-gray-500">
          Retirez un bien si vous devez le repasser dans le portefeuille organisation.
        </p>

        {assignedProperties.length === 0 ? (
          <p className="mt-4 text-sm text-gray-500">Ce proprietaire n&apos;a encore aucun bien rattache.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="hh-table">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">Bien</th>
                  <th className="px-4 py-3">Ville</th>
                  <th className="hh-number px-4 py-3">Unites</th>
                  <th className="hh-number px-4 py-3">Occupees</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {assignedProperties.map((property) => (
                  <tr key={property.id}>
                    <td className="px-4 py-3 font-medium text-[#010a19]">{property.name}</td>
                    <td className="px-4 py-3 text-gray-600">{property.city}</td>
                    <td className="hh-number px-4 py-3 text-gray-600">{property.unitCount}</td>
                    <td className="hh-number px-4 py-3 text-gray-600">{property.occupiedUnitCount}</td>
                    <td className="px-4 py-3">
                      <PendingButton pending={busyPropertyId === property.id} shared
                        type="button"
                        onClick={() => {
                          void handleUnassign(property.id);
                        }}
                        disabled={busyPropertyId === property.id}
                        className="hh-btn hh-btn-outline"
                      >
                        Retirer
                      </PendingButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
