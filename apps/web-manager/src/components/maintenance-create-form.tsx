"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { MaintenancePriority } from "@hhousing/domain";
import { MAINTENANCE_PRIORITY_LABELS } from "../lib/maintenance-labels";

export type MaintenanceUnitOption = {
  id: string;
  label: string;
  tenantId: string | null;
  tenantName: string | null;
};

type MaintenanceCreateFormProps = {
  units: MaintenanceUnitOption[];
};

export default function MaintenanceCreateForm({ units }: MaintenanceCreateFormProps): React.ReactElement {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [unitId, setUnitId] = useState(units[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<MaintenancePriority>("medium");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const unit = units.find((item) => item.id === unitId);
    if (!unit || title.trim().length === 0 || description.trim().length === 0) {
      setError("Choisissez un logement, puis indiquez le titre et la description.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/maintenance", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          unitId: unit.id,
          tenantId: unit.tenantId,
          title: title.trim(),
          description: description.trim(),
          priority
        })
      });
      const body = await response.json() as { success: boolean; error?: string; data?: { id: string } };
      if (!response.ok || !body.success || !body.data) {
        setError(body.error ?? "Impossible d'enregistrer la demande.");
        return;
      }

      setTitle("");
      setDescription("");
      setPriority("medium");
      setOpen(false);
      router.push(`/dashboard/maintenance/${body.data.id}`);
      router.refresh();
    } catch {
      setError("Impossible d'enregistrer la demande.");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => { setOpen(true); }}
        className="rounded-lg bg-[#0063fe] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0052d4]"
      >
        Nouvelle demande
      </button>
    );
  }

  return (
    <form onSubmit={(event) => { void onSubmit(event); }} className="w-full max-w-xl space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0d1526]">
      <div>
        <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500" htmlFor="maintenance-unit">
          Logement
        </label>
        <select
          id="maintenance-unit"
          value={unitId}
          onChange={(event) => { setUnitId(event.target.value); }}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          {units.map((unit) => (
            <option key={unit.id} value={unit.id}>{unit.label}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500" htmlFor="maintenance-title">
          Titre
        </label>
        <input
          id="maintenance-title"
          value={title}
          onChange={(event) => { setTitle(event.target.value); }}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500" htmlFor="maintenance-description">
          Description
        </label>
        <textarea
          id="maintenance-description"
          value={description}
          onChange={(event) => { setDescription(event.target.value); }}
          rows={4}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500" htmlFor="maintenance-priority">
          Priorité
        </label>
        <select
          id="maintenance-priority"
          value={priority}
          onChange={(event) => { setPriority(event.target.value as MaintenancePriority); }}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          {(Object.keys(MAINTENANCE_PRIORITY_LABELS) as MaintenancePriority[]).map((value) => (
            <option key={value} value={value}>{MAINTENANCE_PRIORITY_LABELS[value]}</option>
          ))}
        </select>
      </div>
      {error ? <p className="text-sm text-rose-600">{error}</p> : null}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={busy || units.length === 0}
          className="rounded-lg bg-[#0063fe] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0052d4] disabled:opacity-60"
        >
          {busy ? "Enregistrement..." : "Créer"}
        </button>
        <button
          type="button"
          onClick={() => { setOpen(false); }}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
        >
          Annuler
        </button>
      </div>
    </form>
  );
}
