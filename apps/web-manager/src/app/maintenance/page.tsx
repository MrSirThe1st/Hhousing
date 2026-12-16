import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { DEFAULT_MAINTENANCE_MESSAGE_FR } from "@hhousing/domain";
import {
  readHostnameFromHeaders,
  resolveRequestMaintenanceState
} from "../../lib/maintenance/read-maintenance-edge";
import { getRequestBrandPresentation } from "../../lib/brand/get-request-brand-presentation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Maintenance — Plateforme indisponible",
  robots: { index: false, follow: false }
};

export default async function MaintenancePage(): Promise<React.ReactElement> {
  const headerStore = await headers();
  const hostname = readHostnameFromHeaders((name) => headerStore.get(name));

  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll() {
          /* read-only on this page */
        }
      }
    }
  );

  const state = await resolveRequestMaintenanceState(supabase, hostname);
  const brand = await getRequestBrandPresentation();

  const displayName = state.brandDisplayName || brand.displayName || "la plateforme";
  const primaryColor = state.brandPrimaryColor || brand.primaryColor || "#0063FE";
  const logoUrl = state.brandLogoUrl || brand.logoUrl;
  const supportEmail = state.brandSupportEmail || brand.supportEmail;
  const message = state.messageFr || DEFAULT_MAINTENANCE_MESSAGE_FR;

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-16 dark:bg-[#0a1120]">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-[#0d1526]">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logoUrl}
            alt={displayName}
            className="mb-6 h-10 w-auto object-contain"
          />
        ) : (
          <p className="mb-6 text-lg font-semibold" style={{ color: primaryColor }}>
            {displayName}
          </p>
        )}

        <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Maintenance
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-[#010a19] dark:text-white">
          Service temporairement indisponible
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {message}
        </p>

        {supportEmail ? (
          <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">
            Besoin d&apos;aide ?{" "}
            <a
              href={`mailto:${supportEmail}`}
              className="font-medium underline"
              style={{ color: primaryColor }}
            >
              {supportEmail}
            </a>
          </p>
        ) : null}

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/login"
            className="inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold text-white"
            style={{ backgroundColor: primaryColor }}
          >
            Connexion administrateur
          </Link>
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
          >
            Réessayer
          </Link>
        </div>
      </div>
    </main>
  );
}
