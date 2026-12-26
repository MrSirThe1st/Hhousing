"use client";

import { PendingButton } from "@/components/universal-loading-state";
import { useState } from "react";
import { createSupabaseBrowserClient } from "../../../lib/supabase/browser";

export function ResellerPasswordForm(): React.ReactElement {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (password.length < 8) {
      setError("Le mot de passe doit contenir au moins 8 caractères.");
      return;
    }
    if (password !== confirm) {
      setError("Les mots de passe ne correspondent pas.");
      return;
    }
    setPending(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(updateError.message);
        return;
      }
      setPassword("");
      setConfirm("");
      setMessage("Mot de passe mis à jour.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={(event) => void onSubmit(event)} className="hh-card hh-fields space-y-3">
      <h2 className="text-lg font-semibold">Mot de passe</h2>
      <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Nouveau mot de passe" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0d1526]" />
      <input type="password" value={confirm} onChange={(event) => setConfirm(event.target.value)} placeholder="Confirmer le mot de passe" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0d1526]" />
      <PendingButton pending={pending} type="submit" className="hh-btn hh-btn-primary">Mettre à jour</PendingButton>
      {message ? <p className="text-sm text-emerald-600">{message}</p> : null}
      {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
    </form>
  );
}
