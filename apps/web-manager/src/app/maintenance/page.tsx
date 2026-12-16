import type { Metadata } from "next";
import Image from "next/image";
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
import ForceLightTheme from "../../components/force-light-theme";
import SuppressEmbeddedChat from "../../components/suppress-embedded-chat";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Maintenance — Travaux en cours",
  robots: { index: false, follow: false }
};

/** Short name for the renovation line. Haraka Property reads as Haraka. */
function spokenMaintenanceBrand(displayName: string): string {
  const name = displayName.trim();
  if (/haraka/i.test(name)) return "Haraka";
  if (!name || name === "Site" || name === "la plateforme") return "la plateforme";
  return name;
}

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
  const spokenBrand = spokenMaintenanceBrand(displayName);
  const primaryColor = state.brandPrimaryColor || brand.primaryColor || "#0063FE";
  const logoUrl = state.brandLogoUrl || brand.logoUrl;
  const supportEmail = state.brandSupportEmail || brand.supportEmail;
  const operatorMessage = state.messageFr?.trim() ?? "";
  const showOperatorMessage =
    operatorMessage.length > 0 && operatorMessage !== DEFAULT_MAINTENANCE_MESSAGE_FR;

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#f4f8fc] text-[#1F3B63]">
      <ForceLightTheme />
      <SuppressEmbeddedChat />
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_70%_at_78%_42%,rgba(254,187,2,0.28)_0%,rgba(254,187,2,0)_58%),radial-gradient(70%_60%_at_8%_0%,#EAF2FA_0%,rgba(234,242,250,0)_72%)]"
        aria-hidden="true"
      />

      <div className="relative mx-auto flex min-h-screen w-full max-w-6xl flex-col justify-center px-5 py-12 sm:px-8 lg:px-12 lg:py-16">
        <div className="grid items-center gap-8 lg:grid-cols-2 lg:gap-x-16 lg:gap-y-8">
          <div className="lg:col-start-1 lg:row-start-1">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoUrl}
                alt={displayName}
                className="mb-8 h-10 w-auto object-contain"
              />
            ) : (
              <p className="mb-8 text-lg font-semibold" style={{ color: primaryColor }}>
                {displayName}
              </p>
            )}

            <p className="inline-flex items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#5E7694]">
              <span
                className="h-2.5 w-10 rounded-full bg-[repeating-linear-gradient(-45deg,#FEBB02_0_4px,#1a1744_4px_8px)]"
                aria-hidden="true"
              />
              Maintenance
            </p>
            <h1 className="mt-4 max-w-xl text-[1.85rem] font-bold leading-[1.12] tracking-tight text-[#1F3B63] sm:text-4xl lg:text-[2.75rem] lg:leading-[1.08]">
              Même les plateformes immobilières ont besoin de rénovation.
            </h1>
          </div>

          <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <Image
              src="/brand/maintenance-renovation.png"
              alt="Chantier illustré : barrière rayée, cône de signalisation, pot de peinture et panneau d’avertissement"
              width={980}
              height={825}
              priority
              className="mx-auto h-auto w-full max-w-md lg:max-w-none"
              sizes="(min-width: 1024px) 34rem, 100vw"
            />
          </div>

          <div className="max-w-xl lg:col-start-1 lg:row-start-2">
            <p className="text-base leading-relaxed text-[#3d5573] sm:text-lg">
              Un coup de peinture par-ci, quelques réparations par-là… Nous améliorons {spokenBrand} pour
              mieux vous servir.
            </p>
            <p className="mt-5 border-l-4 border-[#FEBB02] pl-4 text-base font-medium leading-relaxed text-[#1F3B63]">
              Promis, les travaux ne dureront pas aussi longtemps qu&apos;un chantier immobilier.
            </p>

            {showOperatorMessage ? (
              <p className="mt-5 rounded-xl border border-[#d7e4f2] bg-white/80 px-4 py-3 text-sm leading-relaxed text-[#3d5573]">
                {operatorMessage}
              </p>
            ) : null}

            <p className="mt-6 text-base text-[#3d5573]">
              Besoin d&apos;aide ?{" "}
              {supportEmail ? (
                <a
                  href={`mailto:${supportEmail}`}
                  className="font-semibold underline decoration-2 underline-offset-4"
                  style={{ color: primaryColor }}
                >
                  Contactez notre équipe
                </a>
              ) : (
                <span className="font-semibold">Contactez notre équipe</span>
              )}
              .
            </p>
            {supportEmail ? (
              <p className="mt-1 text-sm text-[#5E7694]">{supportEmail}</p>
            ) : null}

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Link
                href="/login"
                className="inline-flex h-12 items-center justify-center rounded-lg px-6 text-sm font-semibold text-white shadow-md transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 sm:text-base"
                style={{ backgroundColor: primaryColor, outlineColor: primaryColor }}
              >
                Connexion administrateur
              </Link>
              <Link
                href="/"
                className="inline-flex h-12 items-center justify-center rounded-lg border border-[#9CB8D6] bg-white/80 px-6 text-sm font-semibold text-[#1F3B63] transition hover:border-[#4A86D4] hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4A86D4] sm:text-base"
              >
                Réessayer
              </Link>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
