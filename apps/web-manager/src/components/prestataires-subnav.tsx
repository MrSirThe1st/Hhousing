"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

const TABS = [
  { href: "/dashboard/prestataires", label: "Par bien", exact: true },
  { href: "/dashboard/prestataires/catalogue", label: "Catalogue", exact: false },
  { href: "/dashboard/prestataires/mes-prestataires", label: "Mes artisans", exact: false }
] as const;

export default function PrestatairesSubnav(): React.ReactElement {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const propertyId = searchParams.get("propertyId");
  const query = propertyId ? `?propertyId=${encodeURIComponent(propertyId)}` : "";

  return (
    <nav className="hh-tabs" aria-label="Sections artisans et services">
      {TABS.map((tab) => {
        const active = tab.exact
          ? pathname === tab.href
          : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={`${tab.href}${query}`}
            aria-current={active ? "page" : undefined}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
