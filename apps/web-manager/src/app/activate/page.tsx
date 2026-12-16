"use client";

import Link from "next/link";
import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createSupabaseBrowserClient } from "../../lib/supabase/browser";
import UniversalLoadingState from "../../components/universal-loading-state";
import PlatformLogoLink from "../../components/platform-logo-link";
import { useBrand } from "../../contexts/brand-context";
import { postPublic } from "../../lib/api-client";

type InvitationPreview = {
  organizationName: string;
  contactEmail: string;
  brandDisplayName: string;
  expiresAtIso: string;
};

function ActivatePageContent(): React.ReactElement {
  const brand = useBrand();
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const returnPath = token ? `/activate?token=${encodeURIComponent(token)}` : "/activate";

  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  const acceptAttemptedRef = useRef(false);

  async function tryAccept(): Promise<void> {
    if (!token) {
      return;
    }
    setBusy(true);
    setError(null);
    const result = await postPublic<{ organizationId: string }>(
      "/api/auth/reseller-invitations/accept",
      { token }
    );
    if (!result.success) {
      setError(result.error);
      setBusy(false);
      return;
    }
    router.push("/dashboard");
    router.refresh();
  }

  useEffect(() => {
    if (!token) {
      setError("Lien d'activation invalide.");
      setLoading(false);
      return;
    }

    let cancelled = false;

    async function load(): Promise<void> {
      setLoading(true);
      const supabase = createSupabaseBrowserClient();
      const sessionResult = await supabase.auth.getSession();
      const hasSession = sessionResult.data.session !== null;
      if (!cancelled) {
        setIsAuthenticated(hasSession);
      }

      const response = await fetch(
        `/api/auth/reseller-invitations/validate?token=${encodeURIComponent(token)}`
      );
      const payload = (await response.json()) as {
        success: boolean;
        data?: { invitation: InvitationPreview };
        error?: string;
      };

      if (cancelled) {
        return;
      }

      if (!payload.success || !payload.data) {
        setError(payload.error ?? "Invitation introuvable.");
        setLoading(false);
        return;
      }

      setPreview(payload.data.invitation);
      setLoading(false);
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (!preview || !isAuthenticated || !token || acceptAttemptedRef.current) {
      return;
    }
    acceptAttemptedRef.current = true;
    void tryAccept();
  }, [preview, isAuthenticated, token]);

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(0,99,254,0.10),_transparent_35%),linear-gradient(180deg,#f8fafc_0%,#eef3f8_100%)] px-6 py-12">
      <div className="mx-auto max-w-lg rounded-3xl border border-slate-200 bg-white p-8 shadow-lg">
        <PlatformLogoLink />
        <p className="mt-6 text-xs uppercase tracking-[0.24em] text-slate-400">Activation organisation</p>
        <h1 className="mt-2 text-2xl font-semibold text-slate-950">
          Rejoindre {brand.displayName}
        </h1>

        {loading || busy ? (
          <UniversalLoadingState minHeightClassName="min-h-24" size="compact" className="mt-6" />
        ) : null}

        {!loading && preview ? (
          <div className="mt-6 space-y-4 text-sm text-slate-600">
            <p>
              <strong>Organisation:</strong> {preview.organizationName}
            </p>
            <p>
              <strong>E-mail invité:</strong> {preview.contactEmail}
            </p>
            <p>
              <strong>Expire le:</strong>{" "}
              {new Date(preview.expiresAtIso).toLocaleDateString("fr-FR")}
            </p>
          </div>
        ) : null}

        {error ? (
          <p className="mt-6 rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">
            {error}
          </p>
        ) : null}

        {!loading && !busy && preview && !isAuthenticated ? (
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href={`/signup?next=${encodeURIComponent(returnPath)}`}
              className="flex-1 rounded-full bg-[#0063fe] px-5 py-3 text-center text-sm font-semibold text-white"
            >
              Créer un compte
            </Link>
            <Link
              href={`/login?next=${encodeURIComponent(returnPath)}`}
              className="flex-1 rounded-full border border-slate-300 px-5 py-3 text-center text-sm font-semibold text-slate-800"
            >
              Se connecter
            </Link>
          </div>
        ) : null}

        {!loading && !busy && preview && isAuthenticated && error ? (
          <button
            type="button"
            className="mt-6 w-full rounded-full bg-slate-950 px-5 py-3 text-sm font-semibold text-white"
            onClick={() => {
              void tryAccept();
            }}
          >
            Réessayer l&apos;activation
          </button>
        ) : null}
      </div>
    </main>
  );
}

function ActivateFallback(): React.ReactElement {
  return (
    <main className="min-h-screen bg-slate-50 px-6 py-12">
      <UniversalLoadingState minHeightClassName="min-h-screen" />
    </main>
  );
}

export default function ActivatePage(): React.ReactElement {
  return (
    <Suspense fallback={<ActivateFallback />}>
      <ActivatePageContent />
    </Suspense>
  );
}