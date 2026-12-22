"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import UniversalLoadingState from "./universal-loading-state";

type AuthorizedWorkspace = {
  kind: "platform" | "reseller" | "operator" | "owner";
  href: string;
  label: string;
};

export default function WorkspacePicker({
  workspaces
}: {
  workspaces: AuthorizedWorkspace[];
}): React.ReactElement {
  const router = useRouter();
  const [switching, startSwitch] = useTransition();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function choose(workspace: AuthorizedWorkspace): Promise<void> {
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/workspace", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode: workspace.kind })
      });
      const payload = (await response.json()) as { success?: boolean; error?: string; data?: { href?: string } };
      if (!response.ok || !payload.success) {
        setError(payload.error ?? "Impossible d'ouvrir cet espace");
        return;
      }
      startSwitch(() => {
        router.push(payload.data?.href ?? workspace.href);
        router.refresh();
      });
    } catch {
      setError("Erreur réseau");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-6 space-y-3">
      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}
      {workspaces.map((workspace) => (
        <button
          key={workspace.kind}
          type="button"
          disabled={pending || switching}
          onClick={() => {
            void choose(workspace);
          }}
          className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-left text-sm font-medium text-[#010a19] transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-white dark:hover:bg-slate-800/60"
        >
          {workspace.label}
          <span className="text-xs text-slate-400">Ouvrir</span>
        </button>
      ))}
      {pending || switching ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#010a19]/35 backdrop-blur-[1px]">
          <UniversalLoadingState minHeightClassName="min-h-0" className="h-full w-full" />
        </div>
      ) : null}
    </div>
  );
}
