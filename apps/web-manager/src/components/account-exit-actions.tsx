"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import UiIcon from "./ui-icon";
import { useAuth } from "../contexts/auth-context";
import { PendingButton } from "./universal-loading-state";

export function useAccountExit() {
  const { signOut } = useAuth();
  const inFlight = useRef(false);
  const [pending, setPending] = useState<"/login" | "/" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function exit(href: "/login" | "/"): Promise<void> {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(href);
    setError(null);
    try {
      await signOut();
      window.location.replace(href);
    } catch {
      setError("La déconnexion a échoué. Veuillez réessayer.");
      inFlight.current = false;
      setPending(null);
    }
  }

  return { exit, pending, error };
}

export default function AccountExitActions(): React.ReactElement {
  const { user } = useAuth();
  const { exit, pending, error } = useAccountExit();

  return (
    <section aria-label="Compte connecté" className="mx-auto mb-5 w-full max-w-xl rounded-xl border border-slate-200 bg-white p-4 text-sm dark:border-slate-700 dark:bg-slate-900">
      {user?.email ? (
        <p className="mb-3 break-all text-slate-600 dark:text-slate-300">
          Compte connecté <strong className="font-semibold text-slate-900 dark:text-white">{user.email}</strong>
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <PendingButton type="button" pending={pending === "/login"} disabled={pending !== null}
          className="hh-btn hh-btn-outline hh-btn-sm" onClick={() => void exit("/login")}>
          Changer de compte
        </PendingButton>
        <PendingButton type="button" pending={pending === "/"} disabled={pending !== null}
          className="hh-btn hh-btn-ghost hh-btn-sm" onClick={() => void exit("/")}>
          <UiIcon name="door-open" /> Se déconnecter
        </PendingButton>
        <Link href="/" className="hh-btn hh-btn-ghost hh-btn-sm">
          <UiIcon name="arrow-left" /> Retour à l’accueil
        </Link>
      </div>
      {error ? <p role="alert" className="mt-2 text-rose-600 dark:text-rose-400">{error}</p> : null}
    </section>
  );
}
