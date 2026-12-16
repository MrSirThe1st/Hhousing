"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type WorkspaceCapabilities = {
  canReseller: boolean;
  canOperator: boolean;
  mode: "reseller" | "operator";
};

export default function WorkspaceSwitcher(): React.ReactElement | null {
  const router = useRouter();
  const [capabilities, setCapabilities] = useState<WorkspaceCapabilities | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const response = await fetch("/api/auth/workspace");
      const payload = (await response.json()) as {
        success: boolean;
        data?: WorkspaceCapabilities;
      };
      if (cancelled || !payload.success || !payload.data) {
        return;
      }
      if (!payload.data.canReseller || !payload.data.canOperator) {
        return;
      }
      setCapabilities(payload.data);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (capabilities === null) {
    return null;
  }

  async function switchMode(mode: "reseller" | "operator"): Promise<void> {
    if (pending || capabilities?.mode === mode) {
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/auth/workspace", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode })
      });
      const payload = (await response.json()) as { success: boolean };
      if (!payload.success) {
        return;
      }
      router.push(mode === "reseller" ? "/reseller" : "/dashboard");
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-900/60">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          void switchMode("reseller");
        }}
        className={`rounded-full px-3 py-1.5 font-medium transition ${
          capabilities.mode === "reseller"
            ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
            : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
        }`}
      >
        Partenaire
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          void switchMode("operator");
        }}
        className={`rounded-full px-3 py-1.5 font-medium transition ${
          capabilities.mode === "operator"
            ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
            : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
        }`}
      >
        Opérateur
      </button>
    </div>
  );
}