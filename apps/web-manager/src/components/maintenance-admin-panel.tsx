"use client";

import { useState } from "react";
import type { PlatformMaintenanceSnapshot } from "@hhousing/domain";

export function MaintenanceAdminPanel({
  initialSnapshot
}: {
  initialSnapshot: PlatformMaintenanceSnapshot;
}): React.ReactElement {
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [globalEnabled, setGlobalEnabled] = useState(initialSnapshot.global.enabled);
  const [globalMessage, setGlobalMessage] = useState(
    initialSnapshot.global.messageFr ?? ""
  );
  const [brandDrafts, setBrandDrafts] = useState(
    Object.fromEntries(
      initialSnapshot.brands.map((brand) => [
        brand.brandId,
        { enabled: brand.enabled, messageFr: brand.messageFr ?? "" }
      ])
    )
  );
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function patch(body: unknown, pendingKey: string): Promise<void> {
    setPending(pendingKey);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/maintenance", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const json = (await response.json()) as {
        success: boolean;
        error?: string;
        data?: { snapshot: PlatformMaintenanceSnapshot };
      };
      if (!response.ok || !json.success || !json.data) {
        setError(json.error ?? "Mise à jour impossible");
        return;
      }
      setSnapshot(json.data.snapshot);
      setGlobalEnabled(json.data.snapshot.global.enabled);
      setGlobalMessage(json.data.snapshot.global.messageFr ?? "");
      setBrandDrafts(
        Object.fromEntries(
          json.data.snapshot.brands.map((brand) => [
            brand.brandId,
            { enabled: brand.enabled, messageFr: brand.messageFr ?? "" }
          ])
        )
      );
      setNotice("Réglages enregistrés.");
    } catch {
      setError("Erreur réseau");
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="space-y-8">
      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900/40 dark:bg-red-950/40 dark:text-red-100">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-100">
          {notice}
        </p>
      ) : null}

      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0d1526]">
        <h3 className="text-lg font-semibold text-[#010a19] dark:text-white">
          Maintenance globale
        </h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Affecte toutes les marques (Haraka, Orbit, …) hors surfaces admin / auth /
          webhooks / cron.
        </p>
        <label className="mt-4 flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
          <input
            type="checkbox"
            checked={globalEnabled}
            onChange={(event) => setGlobalEnabled(event.target.checked)}
          />
          Activer la maintenance globale
        </label>
        <label className="mt-3 block text-sm text-slate-700 dark:text-slate-200">
          Message (FR)
          <textarea
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            rows={3}
            value={globalMessage}
            onChange={(event) => setGlobalMessage(event.target.value)}
            placeholder="La plateforme est temporairement en maintenance…"
          />
        </label>
        <button
          type="button"
          disabled={pending !== null}
          onClick={() =>
            void patch(
              {
                scope: "global",
                enabled: globalEnabled,
                messageFr: globalMessage.trim() || null
              },
              "global"
            )
          }
          className="mt-4 rounded-lg bg-[#010a19] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 dark:bg-white dark:text-[#010a19]"
        >
          {pending === "global" ? "Enregistrement…" : "Enregistrer le global"}
        </button>
        {snapshot.global.updatedAtIso ? (
          <p className="mt-2 text-xs text-slate-400">
            Dernière mise à jour :{" "}
            {new Date(snapshot.global.updatedAtIso).toLocaleString("fr-FR")}
          </p>
        ) : null}
      </section>

      <section className="space-y-4">
        <h3 className="text-lg font-semibold text-[#010a19] dark:text-white">
          Maintenance par marque
        </h3>
        {snapshot.brands.map((brand) => {
          const draft = brandDrafts[brand.brandId] ?? {
            enabled: brand.enabled,
            messageFr: brand.messageFr ?? ""
          };
          return (
            <div
              key={brand.brandId}
              className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0d1526]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium text-[#010a19] dark:text-white">
                    {brand.displayName}
                  </p>
                  <p className="text-xs text-slate-400">
                    {brand.slug} · {brand.brandId}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    brand.enabled
                      ? "bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-100"
                      : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {brand.enabled ? "Maintenance ON" : "Normal"}
                </span>
              </div>
              <label className="mt-4 flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={draft.enabled}
                  onChange={(event) =>
                    setBrandDrafts((prev) => ({
                      ...prev,
                      [brand.brandId]: {
                        ...draft,
                        enabled: event.target.checked
                      }
                    }))
                  }
                />
                Activer pour cette marque
              </label>
              <label className="mt-3 block text-sm text-slate-700 dark:text-slate-200">
                Message (FR)
                <textarea
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  rows={2}
                  value={draft.messageFr}
                  onChange={(event) =>
                    setBrandDrafts((prev) => ({
                      ...prev,
                      [brand.brandId]: {
                        ...draft,
                        messageFr: event.target.value
                      }
                    }))
                  }
                />
              </label>
              <button
                type="button"
                disabled={pending !== null}
                onClick={() =>
                  void patch(
                    {
                      scope: "brand",
                      brandId: brand.brandId,
                      enabled: draft.enabled,
                      messageFr: draft.messageFr.trim() || null
                    },
                    brand.brandId
                  )
                }
                className="mt-4 rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-800 disabled:opacity-60 dark:border-slate-700 dark:text-slate-100"
              >
                {pending === brand.brandId
                  ? "Enregistrement…"
                  : "Enregistrer cette marque"}
              </button>
            </div>
          );
        })}
      </section>
    </div>
  );
}
