"use client";

import Image from "next/image";
import Link from "next/link";
import { useOptionalBrand } from "../../contexts/brand-context";

interface PlatformLogoLinkProps {
  subtitle?: string;
  centered?: boolean;
}

export default function OwnerPortalLogoLink({ subtitle, centered = false }: PlatformLogoLinkProps): React.ReactElement {
  const brand = useOptionalBrand();
  const displayName = brand?.displayName ?? "Haraka Property";
  const logoSrc = brand?.logoUrl || "/brand/haraka-pay-logo.svg";
  const primaryColor = brand?.primaryColor ?? "#0063fe";

  return (
    <div className={centered ? "text-center" : "text-left"}>
      <Link
        href="/login"
        className={`inline-flex items-center gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-3 text-[#010a19] shadow-sm transition hover:bg-blue-50 ${centered ? "justify-center" : "justify-start"}`}
        style={{ ["--brand-primary" as string]: primaryColor }}
        aria-label={`Retour à la connexion — ${displayName}`}
      >
        {brand?.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoSrc} alt={displayName} width={44} height={44} className="h-11 w-11 object-contain" />
        ) : (
          <Image src="/brand/haraka-pay-logo.svg" alt={displayName} width={44} height={44} className="h-11 w-11" />
        )}
        <span className="text-left">
          <span className="block text-lg font-semibold tracking-tight">{displayName}</span>
          <span className="block text-xs uppercase tracking-[0.16em] text-gray-500">Owner portal</span>
        </span>
      </Link>
      {subtitle ? <p className="mt-3 text-sm text-gray-600">{subtitle}</p> : null}
    </div>
  );
}
