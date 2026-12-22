"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/admin/billing", label: "Aperçu", exact: true },
  { href: "/admin/billing/invoices", label: "Factures", exact: false },
  { href: "/admin/billing/payments", label: "Paiements", exact: false },
  { href: "/admin/billing/settings", label: "Paramètres", exact: false }
] as const;

export default function AdminBillingSubnav(): React.ReactElement {
  const pathname = usePathname();

  return (
    <nav
      className="hh-tabs"
      aria-label="Sections facturation admin"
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
