"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createSupabaseBrowserClient } from "../../lib/supabase/browser";
import UniversalLoadingState from "../../components/universal-loading-state";

function ActivateResellerAdminContent(): React.ReactElement {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [email, setEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) {
      setError("Jeton d’invitation manquant.");
      return;
    }
    void (async () => {
      const response = await fetch(`/api/auth/reseller-admin-invitations/validate?token=${encodeURIComponent(token)}`);
      const body = (await response.json()) as { success: boolean; data?: { contactEmail: string }; error?: string };
      if (!response.ok || !body.success) {
        setError(body.error ?? "Invitation invalide");
        return;
      }
      setEmail(body.data?.contactEmail ?? null);
    })();
  }, [token]);

  async function accept(): Promise<void> {
    setBusy(true);
    setError(null);
    const supabase = createSupabaseBrowserClient();
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      router.push(`/login?next=${encodeURIComponent(`/activate-reseller-admin?token=${token}`)}`);
      return;
    }
    const response = await fetch("/api/auth/reseller-admin-invitations/accept", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token })
    });
    const body = (await response.json()) as { success: boolean; error?: string };
    if (!response.ok || !body.success) {
      setError(body.error ?? "Acceptation impossible");
      setBusy(false);
      return;
    }
    router.push("/reseller");
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-lg space-y-4 px-4 py-16">
      <h1 className="text-2xl font-semibold">Invitation administrateur</h1>
      {email ? <p className="text-sm text-slate-600">Invitation destinée à {email}.</p> : null}
      {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
      <button type="button" disabled={busy || !email} onClick={() => void accept()} className="hh-btn hh-btn-primary">
        Accepter l’invitation
      </button>
      <p className="text-sm">
        Pas encore de compte ? <Link href={`/signup?next=${encodeURIComponent(`/activate-reseller-admin?token=${token}`)}`} className="underline">Créer un compte</Link>
      </p>
    </div>
  );
}

export default function ActivateResellerAdminPage(): React.ReactElement {
  return (
    <Suspense fallback={<UniversalLoadingState size="compact" />}>
      <ActivateResellerAdminContent />
    </Suspense>
  );
}
