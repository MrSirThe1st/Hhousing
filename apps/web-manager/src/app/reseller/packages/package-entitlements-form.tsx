"use client";

import UniversalLoadingState from "../../../components/universal-loading-state";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { CORE_MODULE_KEYS, type CoreModuleKey, type PackageEntitlement } from "@hhousing/domain";
import { CORE_MODULE_COVERAGE } from "../../../lib/entitlements/core-module-coverage";

const LABEL_BY_KEY = new Map(
  CORE_MODULE_COVERAGE.map((entry) => [entry.moduleKey, entry.labelFr])
);

export function PackageEntitlementsForm({
  packageId,
  entitlements
}: {
  packageId: string;
  entitlements: PackageEntitlement[];
}): React.ReactElement {
  const router = useRouter();
  const initial = useMemo(() => {
    const map = new Map<CoreModuleKey, boolean>();
    for (const key of CORE_MODULE_KEYS) {
      map.set(key, entitlements.find((row) => row.moduleKey === key)?.enabled ?? false);
    }
    return map;
  }, [entitlements]);

  const [enabled, setEnabled] = useState<Record<string, boolean>>(() =>
    Object.fromEntries([...initial.entries()])
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function onSave(): Promise<void> {
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      const payload = {
        entitlements: CORE_MODULE_KEYS.map((moduleKey) => ({
          moduleKey,
          enabled: Boolean(enabled[moduleKey])
        }))
      };
      const response = await fetch(
        `/api/reseller/packages/${encodeURIComponent(packageId)}/entitlements`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload)
        }
      );
      const body = (await response.json()) as { success: boolean; error?: string };
      if (!response.ok || !body.success) {
        setError(body.error ?? "Enregistrement impossible");
        return;
      }
      setMessage("Modules mis à jour.");
      router.refresh();
    } catch {
      setError("Erreur réseau");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
        Modules inclus
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {CORE_MODULE_KEYS.map((moduleKey) => (
          <label
            key={moduleKey}
            className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200"
          >
            <input
              type="checkbox"
              checked={Boolean(enabled[moduleKey])}
              onChange={(event) => {
                setEnabled((prev) => ({
                  ...prev,
                  [moduleKey]: event.target.checked
                }));
              }}
            />
            {LABEL_BY_KEY.get(moduleKey) ?? moduleKey}
          </label>
        ))}
      </div>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          void onSave();
        }}
        className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-600"
      >
        {pending && <UniversalLoadingState size="button" className="mr-2" />}
        {pending ? "Enregistrement…" : "Enregistrer les modules"}
      </button>
      {message ? <p className="text-sm text-emerald-600">{message}</p> : null}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
