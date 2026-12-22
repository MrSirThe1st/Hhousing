"use client";

import { PendingButton } from "@/components/universal-loading-state";
import UiIcon from "@/components/ui-icon";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function CreatePackageForm(): React.ReactElement {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/reseller/packages", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          code,
          name,
          description: description.trim() || null
        })
      });
      const body = (await response.json()) as { success: boolean; error?: string };
      if (!response.ok || !body.success) {
        setError(body.error ?? "Création impossible");
        return;
      }
      setCode("");
      setName("");
      setDescription("");
      setMessage("Offre créée.");
      router.refresh();
    } catch {
      setError("Erreur réseau");
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        void onSubmit(event);
      }}
      className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0d1526]"
    >
      <h2 className="text-sm font-semibold text-[#010a19] dark:text-white">
        Nouvelle offre
      </h2>
      <div className="grid gap-3 md:grid-cols-3">
        <input
          required
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="Code (ex. core_pilot)"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0a1120] dark:text-white"
        />
        <input
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Nom affiché"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0a1120] dark:text-white"
        />
        <input
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Description (facultative)"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0a1120] dark:text-white"
        />
      </div>
      <PendingButton pending={pending}
        type="submit"
        className="hh-btn hh-btn-primary hh-btn-admin"
      >
        <UiIcon name="plus" /> Créer l'offre
      </PendingButton>
      {message ? <p className="text-sm text-emerald-600">{message}</p> : null}
      {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
    </form>
  );
}
