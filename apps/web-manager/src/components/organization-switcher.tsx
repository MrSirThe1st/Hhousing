"use client";

import { StandardSelect } from "@/components/standard-select";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export type OrganizationSwitcherOption = {
  organizationId: string;
  name: string;
};

type OrganizationSwitcherProps = {
  currentOrganizationId: string;
  options: OrganizationSwitcherOption[];
};

/**
 * Minimal multi-org switcher (same brand). Posts to select-organization cookie API.
 */
export default function OrganizationSwitcher({
  currentOrganizationId,
  options
}: OrganizationSwitcherProps): React.ReactElement | null {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (options.length <= 1) {
    return null;
  }

  async function onChange(organizationId: string): Promise<void> {
    if (organizationId === currentOrganizationId) {
      return;
    }
    setError(null);
    try {
      const response = await fetch("/api/auth/select-organization", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId })
      });
      const body = (await response.json()) as { success?: boolean; error?: string };
      if (!response.ok || !body.success) {
        setError(body.error ?? "Impossible de changer d'organisation");
        return;
      }
      startTransition(() => {
        router.refresh();
      });
    } catch {
      setError("Impossible de changer d'organisation");
    }
  }

  return (
    <div className="min-w-0">
      <label className="sr-only" htmlFor="org-switcher">
        Organisation
      </label>
      <StandardSelect
        id="org-switcher"
        className="max-w-[11rem] truncate rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-[#010a19] dark:border-slate-700 dark:bg-[#0d1526] dark:text-slate-100"
        value={currentOrganizationId}
        disabled={pending}
        onChange={(event) => {
          void onChange(event.target.value);
        }}
      >
        {options.map((option) => (
          <option key={option.organizationId} value={option.organizationId}>
            {option.name}
          </option>
        ))}
      </StandardSelect>
      {error ? <p className="mt-1 text-[10px] text-red-600 dark:text-red-400">{error}</p> : null}
    </div>
  );
}
