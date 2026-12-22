"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/dashboard/billing", label: "Aperçu", exact: true },
  { href: "/dashboard/billing/invoices", label: "Factures Haraka", exact: false },
  { href: "/dashboard/billing/payments", label: "Paiements", exact: false },
  { href: "/dashboard/billing/settings", label: "Paramètres", exact: false }
] as const;

export default function DashboardBillingSubnav(): React.ReactElement {
  const pathname = usePathname();

  return (
    <nav
      className="hh-tabs"
      aria-label="Sections abonnement Haraka"
    >
      {TABS.map((tab) => {
        const active = tab.exact
          ? pathname === tab.href
          : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
