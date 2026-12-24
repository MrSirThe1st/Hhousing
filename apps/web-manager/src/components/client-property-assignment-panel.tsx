"use client";

import { SearchableSelect } from "@/components/searchable-select";

import { requestFailed } from "@/components/request-feedback";
import { PendingButton } from "@/components/universal-loading-state";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Property } from "@hhousing/domain";
import { patchWithAuth } from "../lib/api-client";

interface AssignablePropertyOption {
  id: string;
  name: string;
  city: string;
  unitCount: number;
}

interface ClientPropertyAssignmentPanelProps {
  clientId: string;
  assignableProperties: AssignablePropertyOption[];
}

export default function ClientPropertyAssignmentPanel({
  clientId,
  assignableProperties
}: ClientPropertyAssignmentPanelProps): React.ReactElement {
  const router = useRouter();
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAssign(): Promise<void> {
    if (!selectedPropertyId) {
      return;
    }

    setBusy(true);
    setError(null);

    const result = await patchWithAuth<Property>(`/api/properties/${selectedPropertyId}/client`, {
      clientId
    }).catch(requestFailed);

    if (!result.success) {
      setError(result.error);
      setBusy(false);
      return;
    }

    setSelectedPropertyId("");
    router.refresh();
  }

  return (
    <section className="hh-card">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#010a19]">Affecter un bien à ce client</h2>
          <p className="mt-1 text-sm text-slate-500">
            Rattachez directement un bien géré à cette fiche client.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SearchableSelect
            label="Bien géré"
            value={selectedPropertyId}
            disabled={assignableProperties.length === 0 || busy}
            className="min-w-70"
            placeholder={"Sélectionner un bien géré"}
            onChange={(choice) => setSelectedPropertyId(choice)}
            options={[
              { value: "", label: "Sélectionner un bien géré" },
              ...assignableProperties.map((item) => ({ value: item.id, label: item.name, description: `${item.city} · ${item.unitCount} logement(s)` }))
            ]}
          />
          <PendingButton pending={busy}
            type="button"
            onClick={() => { void handleAssign(); }}
            disabled={busy || selectedPropertyId.length === 0 || assignableProperties.length === 0}
            className="hh-btn hh-btn-primary"
          >
            Affecter
          </PendingButton>
        </div>
      </div>

      {error ? (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {assignableProperties.length === 0 ? (
        <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-600">
          Aucun bien disponible à affecter pour le moment.
          <Link href="/dashboard/properties" className="ml-1 font-medium text-[#0063fe] hover:underline">
            Ouvrir les propriétés
          </Link>
        </div>
      ) : null}
    </section>
  );
}