"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { MaintenanceRequest, MaintenanceStatus, MaintenanceTimelineEvent } from "@hhousing/domain";
import { MAINTENANCE_STATUS_LABELS, maintenanceStatusLabel } from "../lib/maintenance-labels";

type MaintenanceDetailPanelProps = {
  request: MaintenanceRequest;
  timeline: MaintenanceTimelineEvent[];
  unitLabel: string;
  tenantName: string | null;
  canUpdate: boolean;
};

const EVENT_LABELS: Record<MaintenanceTimelineEvent["eventType"], string> = {
  created: "Créée",
  status_changed: "Statut modifié",
  assigned: "Assignation",
  internal_note_updated: "Note interne",
  resolution_note_updated: "Note de résolution"
};

export default function MaintenanceDetailPanel({
  request,
  timeline,
  unitLabel,
  tenantName,
  canUpdate
}: MaintenanceDetailPanelProps): React.ReactElement {
  const router = useRouter();
  const [status, setStatus] = useState<MaintenanceStatus>(request.status);
  const [assignedToName, setAssignedToName] = useState(request.assignedToName ?? "");
  const [internalNotes, setInternalNotes] = useState(request.internalNotes ?? "");
  const [resolutionNotes, setResolutionNotes] = useState(request.resolutionNotes ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const response = await fetch(`/api/maintenance/${request.id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          assignedToName: assignedToName.trim().length > 0 ? assignedToName.trim() : null,
          internalNotes: internalNotes.trim().length > 0 ? internalNotes.trim() : null,
          resolutionNotes: resolutionNotes.trim().length > 0 ? resolutionNotes.trim() : null
        })
      });
      const body = await response.json() as { success: boolean; error?: string };
      if (!response.ok || !body.success) {
        setError(body.error ?? "Impossible de mettre à jour la demande.");
        return;
      }

      setSaved(true);
      router.refresh();
    } catch {
      setError("Impossible de mettre à jour la demande.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0d1526]">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{unitLabel}</p>
          <h1 className="mt-1 text-2xl font-semibold text-[#010a19] dark:text-white">{request.title}</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{request.description}</p>
          <p className="mt-3 text-sm text-slate-500">
            {tenantName ?? "Ouverte par le gestionnaire"} · {maintenanceStatusLabel(request.status)}
          </p>
        </div>

        {request.photoUrls.length > 0 ? (
          <div className="flex flex-wrap gap-3">
            {request.photoUrls.map((url) => (
              <a key={url} href={url} target="_blank" rel="noreferrer" className="block h-24 w-24 overflow-hidden rounded-lg border border-slate-200">
                <img src={url} alt="" className="h-full w-full object-cover" />
              </a>
            ))}
          </div>
        ) : null}

        {canUpdate ? (
          <form onSubmit={(event) => { void onSubmit(event); }} className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500" htmlFor="maintenance-status">
                Statut
              </label>
              <select
                id="maintenance-status"
                value={status}
                onChange={(event) => { setStatus(event.target.value as MaintenanceStatus); }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {(Object.keys(MAINTENANCE_STATUS_LABELS) as MaintenanceStatus[]).map((value) => (
                  <option key={value} value={value}>{MAINTENANCE_STATUS_LABELS[value]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500" htmlFor="maintenance-assignee">
                Assigné à
              </label>
              <input
                id="maintenance-assignee"
                value={assignedToName}
                onChange={(event) => { setAssignedToName(event.target.value); }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500" htmlFor="maintenance-internal">
                Notes internes
              </label>
              <textarea
                id="maintenance-internal"
                value={internalNotes}
                onChange={(event) => { setInternalNotes(event.target.value); }}
                rows={3}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500" htmlFor="maintenance-resolution">
                Note de résolution
              </label>
              <textarea
                id="maintenance-resolution"
                value={resolutionNotes}
                onChange={(event) => { setResolutionNotes(event.target.value); }}
                rows={3}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            {error ? <p className="text-sm text-rose-600">{error}</p> : null}
            {saved ? <p className="text-sm text-emerald-700">Demande mise à jour.</p> : null}
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#0063fe] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0052d4] disabled:opacity-60"
            >
              {busy ? "Enregistrement..." : "Enregistrer"}
            </button>
          </form>
        ) : (
          <div className="space-y-2 border-t border-slate-200 pt-4 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-300">
            <p>Assigné à : {request.assignedToName ?? "Personne"}</p>
            {request.resolutionNotes ? <p>Résolution : {request.resolutionNotes}</p> : null}
          </div>
        )}
      </section>

      <aside className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0d1526]">
        <h2 className="text-sm font-semibold text-[#010a19] dark:text-white">Historique</h2>
        <ol className="mt-4 space-y-3">
          {timeline.map((event) => (
            <li key={event.id} className="border-l-2 border-slate-200 pl-3 dark:border-slate-700">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{EVENT_LABELS[event.eventType]}</p>
              <p className="text-xs text-slate-500">
                {event.statusTo ? maintenanceStatusLabel(event.statusTo) : event.assignedToName ?? event.note ?? ""}
              </p>
            </li>
          ))}
        </ol>
      </aside>
    </div>
  );
}
