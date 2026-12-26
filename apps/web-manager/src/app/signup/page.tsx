"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import posthog from "posthog-js";
import { createSupabaseBrowserClient } from "../../lib/supabase/browser";
import PlatformLogoLink from "../../components/platform-logo-link";
import { useBrand } from "../../contexts/brand-context";
import {
  invitationSignupTokenFromNext,
  isInvitationSignupNext,
  safeNextPath
} from "../../lib/brand/invite-signup";
import UniversalLoadingState from "../../components/universal-loading-state";

function SignupPageContent(): React.ReactElement {
  const brand = useBrand();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get("next"));
  const inviteToken = invitationSignupTokenFromNext(nextPath);
  const inviteSignupCandidate = isInvitationSignupNext(nextPath);
  const [inviteValidated, setInviteValidated] = useState<boolean | null>(
    brand.allowsPublicRegistration || !inviteSignupCandidate ? true : null
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);

  useEffect(() => {
    if (brand.allowsPublicRegistration || !inviteSignupCandidate || !inviteToken) {
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const validatePath = nextPath?.startsWith("/activate-reseller-admin")
          ? "/api/auth/reseller-admin-invitations/validate"
          : "/api/auth/reseller-invitations/validate";
        const response = await fetch(
          `${validatePath}?token=${encodeURIComponent(inviteToken)}`,
          { credentials: "include" }
        );
        if (!cancelled) {
          setInviteValidated(response.ok);
        }
      } catch {
        if (!cancelled) {
          setInviteValidated(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [brand.allowsPublicRegistration, inviteSignupCandidate, inviteToken]);

  const inviteSignupAllowed =
    !brand.allowsPublicRegistration && inviteSignupCandidate && inviteValidated === true;

  async function handleGoogleSignIn(): Promise<void> {
    setError(null);
    setLoading(true);
    posthog.capture("google_oauth_started", {
      source: "signup"
    });
    const supabase = createSupabaseBrowserClient();
    const callbackUrl = new URL(`${window.location.origin}/auth/callback`);
    if (nextPath) {
      callbackUrl.searchParams.set("next", nextPath);
    }
    const { error: authError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: callbackUrl.toString()
      }
    });

    if (authError) {
      posthog.captureException(authError);
      setError(authError.message || "Erreur lors de l'authentification avec Google");
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError("Les mots de passe ne correspondent pas");
      return;
    }

    if (password.length < 6) {
      setError("Le mot de passe doit contenir au moins 6 caractères");
      return;
    }

    setLoading(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      if (nextPath) callbackUrl.searchParams.set("next", nextPath);

      const { data, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: name },
          emailRedirectTo: callbackUrl.toString()
        }
      });

      if (authError || !data.user) {
        if (authError) posthog.captureException(authError);
        setError(authError?.message || "Erreur lors de l’inscription");
        setLoading(false);
        return;
      }

      if (!data.session) {
        setNeedsVerification(true);
        setLoading(false);
        return;
      }

      posthog.identify(data.user.id, { email, name });
      posthog.capture("user_signed_up", { method: "email" });
      window.location.replace(nextPath ?? "/login");
    } catch {
      setError("L’inscription a échoué. Veuillez réessayer.");
      setLoading(false);
    }
  }

  if (!brand.allowsPublicRegistration && inviteSignupCandidate && inviteValidated === null) {
    return (
      <main className="relative flex min-h-dvh items-center justify-center bg-white px-4 py-8 sm:py-10">
        <UniversalLoadingState scope="viewport" />
      </main>
    );
  }

  if (!brand.allowsPublicRegistration && !inviteSignupAllowed) {
    return (
      <main className="relative flex min-h-dvh items-center justify-center bg-white px-4 py-8 sm:py-10">
        <div className="relative my-auto w-full max-w-md">
          <div className="mb-5 text-center sm:mb-6">
            <PlatformLogoLink centered />
          </div>
          <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-xl shadow-slate-200/50 sm:p-6">
            <h1 className="text-xl font-bold text-slate-900">Inscription indisponible</h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              La création de compte en libre-service n&apos;est pas ouverte sur {brand.displayName}.
              Demandez une invitation à votre administrateur
              {brand.supportEmail ? (
                <>
                  {" "}
                  ou contactez{" "}
                  <a
                    href={`mailto:${brand.supportEmail}`}
                    className="font-semibold text-[#0063fe] hover:underline"
                  >
                    {brand.supportEmail}
                  </a>
                </>
              ) : null}
              .
            </p>
            <Link
              href="/login"
              className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-lg bg-[#0063fe] px-4 text-sm font-semibold text-white"
            >
              Retour à la connexion
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main
      className="relative flex min-h-dvh items-center justify-center bg-white px-4 py-8 sm:py-10"
      style={{
        backgroundImage: "url('/brand/MOTIFS.png')",
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat"
      }}
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden bg-slate-50/30" />

      <div className="relative my-auto w-full max-w-md">
        <div className="mb-5 text-center sm:mb-6">
          <PlatformLogoLink centered />
        </div>

        <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-xl shadow-slate-200/50 sm:p-6">
          <div className="mb-4">
            <h1 className="text-xl font-bold text-slate-900">Inscription</h1>
            <p className="mt-1 text-xs text-slate-600">
              Commencez à gérer vos propriétés
            </p>
          </div>

          {needsVerification ? (
            <p role="status" className="mb-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
              Consultez votre boîte e-mail pour confirmer votre inscription, puis connectez-vous.
            </p>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label
                htmlFor="name"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Nom complet
              </label>
              <input
                id="name"
                type="text"
                autoComplete="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-[#0063fe] focus:ring-2 focus:ring-[#0063fe]/15"
                placeholder="Jean Dupont"
              />
            </div>

            <div>
              <label
                htmlFor="email"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Adresse e-mail
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-[#0063fe] focus:ring-2 focus:ring-[#0063fe]/15"
                placeholder="vous@example.com"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Mot de passe
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white pl-3.5 pr-10 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-[#0063fe] focus:ring-2 focus:ring-[#0063fe]/15"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600 focus:outline-none"
                  aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                >
                  {showPassword ? (
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                    </svg>
                  ) : (
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
              </div>
              <p className="mt-1 text-[10px] text-slate-500">Minimum 6 caractères</p>
            </div>

            <div>
              <label
                htmlFor="confirmPassword"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Confirmer le mot de passe
              </label>
              <div className="relative">
                <input
                  id="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white pl-3.5 pr-10 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-[#0063fe] focus:ring-2 focus:ring-[#0063fe]/15"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600 focus:outline-none"
                  aria-label={showConfirmPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                >
                  {showConfirmPassword ? (
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                    </svg>
                  ) : (
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            {error !== null && (
              <div className="flex items-start gap-3 rounded-lg bg-red-50 border border-red-200 px-3.5 py-2">
                <svg className="h-4 w-4 text-red-600 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p className="text-xs text-red-700">{error}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex h-11 w-full items-center justify-center rounded-lg bg-[#0063fe] px-4 text-sm font-semibold text-white shadow-lg shadow-blue-500/25 transition hover:bg-[#0052d4] hover:shadow-blue-500/35 focus:outline-none focus:ring-2 focus:ring-[#0063fe]/40 disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none"
            >
              {loading ? "Création du compte…" : "Créer mon compte"}
            </button>
          </form>

          <div className="relative my-4 flex items-center justify-center">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-100"></div>
            </div>
            <span className="relative bg-white px-4 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Ou continuer avec
            </span>
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="inline-flex h-11 w-full items-center justify-center gap-3 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-500/10 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24">
              <path
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                fill="#4285F4"
              />
              <path
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                fill="#34A853"
              />
              <path
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                fill="#FBBC05"
              />
              <path
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                fill="#EA4335"
              />
            </svg>
            Google
          </button>

          <div className="mt-4 pt-4 border-t border-slate-100">
            <p className="text-center text-xs text-slate-600">
              Vous avez déjà un compte ?{" "}
              <Link
                href={nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : "/login"}
                className="font-semibold text-[#0063fe] hover:text-[#0052d4] transition"
              >
                Se connecter
              </Link>
            </p>
          </div>
        </div>

        <p className="mt-4 text-center text-[10px] text-slate-500">
          En créant un compte, vous acceptez nos{" "}
          <Link href="/conditions-utilisation" className="underline hover:text-slate-700">
            conditions d&apos;utilisation
          </Link>{" "}
          et notre{" "}
          <Link href="/politique-de-confidentialite" className="underline hover:text-slate-700">
            politique de confidentialité
          </Link>
          .
        </p>
      </div>
    </main>
  );
}

export default function SignupPage(): React.ReactElement {
  return (
    <Suspense fallback={null}>
      <SignupPageContent />
    </Suspense>
  );
}
