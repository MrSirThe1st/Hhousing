"use client";

import { PendingButton } from "@/components/universal-loading-state";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function PrincipalTransferForm({
  members
}: {
  members: Array<{ userId: string; displayName: string }>;
}): React.ReactElement | null {
  const router = useRouter();
  const [userId, setUserId] = useState(members[0]?.userId ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (members.length === 0) {
    return null;
  }

  async function onSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/organization/principal", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId })
      });
      const payload = (await response.json()) as { success?: boolean; error?: string };
      if (!response.ok || !payload.success) {
        setError(payload.error ?? "Le transfert a échoué");
        return;
      }
      router.refresh();
    } catch {
      setError("Erreur réseau");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={(event) => void onSubmit(event)} className="mt-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
      <p className="text-sm font-medium text-slate-900 dark:text-white">Transférer la propriété de l&apos;organisation</p>
      <p className="mt-1 text-xs text-slate-500">Le nouveau titulaire doit déjà être un opérateur actif de cette organisation.</p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <select
          value={userId}
          onChange={(event) => setUserId(event.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0d1526] dark:text-white"
        >
          {members.map((member) => (
            <option key={member.userId} value={member.userId}>
              {member.displayName}
            </option>
          ))}
        </select>
        <PendingButton pending={pending}
          type="submit"
          disabled={pending || !userId}
          className="hh-btn hh-btn-primary"
        >
          Transférer
        </PendingButton>
      </div>
      {error ? <p className="mt-2 text-sm text-red-600">{error}</p> : null}
    </form>
  );
}
