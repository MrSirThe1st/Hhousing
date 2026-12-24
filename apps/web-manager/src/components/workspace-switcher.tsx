"use client";

import { StandardSelect } from "@/components/standard-select";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type WorkspaceKind = "platform" | "reseller" | "operator" | "owner";

type AuthorizedWorkspace = {
  kind: WorkspaceKind;
  href: string;
  label: string;
};

export default function WorkspaceSwitcher({
  currentKind
}: {
  currentKind: WorkspaceKind;
}): React.ReactElement | null {
  const router = useRouter();
  const [workspaces, setWorkspaces] = useState<AuthorizedWorkspace[] | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const response = await fetch("/api/auth/workspace");
      const payload = (await response.json()) as {
        success: boolean;
        data?: { workspaces?: AuthorizedWorkspace[] };
      };
      if (cancelled || !payload.success || !payload.data?.workspaces) {
        return;
      }
      setWorkspaces(payload.data.workspaces);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (workspaces === null || workspaces.length < 2) {
    return null;
  }

  async function switchMode(workspace: AuthorizedWorkspace): Promise<void> {
    if (pending || workspace.kind === currentKind) {
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/auth/workspace", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode: workspace.kind })
      });
      const payload = (await response.json()) as { success: boolean; data?: { href?: string } };
      if (!payload.success) {
        return;
      }
      router.push(payload.data?.href ?? workspace.href);
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <label className="inline-flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
      <span className="sr-only">Changer d&apos;espace</span>
      <StandardSelect
        disabled={pending}
        value={currentKind}
        onChange={(event) => {
          const next = workspaces.find((workspace) => workspace.kind === event.target.value);
          if (next) {
            void switchMode(next);
          }
        }}
        className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-100"
      >
        {workspaces.map((workspace) => (
          <option key={workspace.kind} value={workspace.kind}>
            {workspace.label}
          </option>
        ))}
      </StandardSelect>
    </label>
  );
}
