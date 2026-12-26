"use client";

import UiIcon from "@/components/ui-icon";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import LogoutButton from "./logout-button";
import { SidebarIcon, type IconName } from "./sidebar-icons";
import ThemeToggle from "./theme-toggle";

type NavItem = {
  href: string;
  label: string;
  icon: IconName;
  exact?: boolean;
};

const PRIMARY_TABS: NavItem[] = [
  { href: "/reseller", label: "Accueil", icon: "dashboard", exact: true },
  { href: "/reseller/clients", label: "Clients", icon: "clients" },
  { href: "/reseller/packages", label: "Offres", icon: "payments" },
  { href: "/reseller/invitations", label: "Invitations", icon: "messages" }
];

const MENU_ITEMS: NavItem[] = [
  { href: "/reseller/users", label: "Utilisateurs", icon: "team" },
  { href: "/reseller/subscriptions", label: "Abonnements", icon: "revenues" },
  { href: "/reseller/reports", label: "Rapports", icon: "reports" },
  { href: "/reseller/activity", label: "Journal", icon: "audit" },
  { href: "/reseller/settings", label: "Paramètres", icon: "settings" }
];

function isNavActive(pathname: string, item: NavItem): boolean {
  if (item.exact) {
    return pathname === item.href;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export default function ResellerBottomNavigation({
  displayName
}: {
  displayName: string;
}): React.ReactElement {
  const pathname = usePathname();
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  useEffect(() => {
    document.body.style.overflow = isDrawerOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [isDrawerOpen]);

  return (
    <>
      <nav className="fixed bottom-0 inset-x-0 z-50 flex h-16 w-full items-center justify-around border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden dark:border-slate-800 dark:bg-[#0d1526]">
        {PRIMARY_TABS.map((item) => {
          const isActive = isNavActive(pathname, item);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setIsDrawerOpen(false)}
              className="flex h-full min-h-[44px] min-w-[44px] flex-1 flex-col items-center justify-center"
            >
              <span className={isActive ? "text-[#0063fe]" : "text-slate-500 dark:text-slate-400"}>
                <SidebarIcon name={item.icon} active className="h-7 w-7" />
              </span>
              <span className={`mt-1 w-full truncate px-0.5 text-center text-[10px] ${isActive ? "font-medium text-[#0063fe]" : "text-slate-500"}`}>
                {item.label}
              </span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setIsDrawerOpen((prev) => !prev)}
          className="flex h-full min-h-[44px] min-w-[44px] flex-1 flex-col items-center justify-center"
          aria-expanded={isDrawerOpen}
          aria-label="Ouvrir le menu de navigation"
        >
          <svg viewBox="0 0 24 24" fill="none" className="h-7 w-7 text-slate-500" aria-hidden="true">
            <circle cx="5" cy="12" r="2" stroke="currentColor" strokeWidth="1.8" />
            <circle cx="12" cy="12" r="2" stroke="currentColor" strokeWidth="1.8" />
            <circle cx="19" cy="12" r="2" stroke="currentColor" strokeWidth="1.8" />
          </svg>
          <span className="mt-1 text-[10px] text-slate-500">Menu</span>
        </button>
      </nav>
      {isDrawerOpen ? (
        <div className="fixed inset-0 z-40 bg-slate-900/40 md:hidden" onClick={() => setIsDrawerOpen(false)} />
      ) : null}
      <div
        className={`fixed bottom-0 inset-x-0 z-50 max-h-[85vh] overflow-y-auto rounded-t-2xl border-t border-slate-200 bg-white pb-[calc(4rem+env(safe-area-inset-bottom))] shadow-xl transition-transform md:hidden dark:border-slate-800 dark:bg-[#0d1526] ${
          isDrawerOpen ? "translate-y-0" : "translate-y-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3 dark:border-slate-800">
          <div>
            <h3 className="font-semibold text-slate-900 dark:text-white">Menu</h3>
            <p className="text-xs text-slate-500">{displayName}</p>
          </div>
          <button type="button" onClick={() => setIsDrawerOpen(false)} className="hh-btn hh-btn-ghost hh-btn-icon" aria-label="Fermer le menu">
            <UiIcon name="x" />
          </button>
        </div>
        <div className="grid grid-cols-3 gap-3 p-4">
          {MENU_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setIsDrawerOpen(false)}
              className="flex min-h-[80px] flex-col items-center justify-center rounded-xl border border-slate-100 p-3 text-center text-xs dark:border-slate-800"
            >
              <SidebarIcon name={item.icon} active className="mb-2 h-6 w-6" />
              {item.label}
            </Link>
          ))}
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-4 py-3 dark:border-slate-800">
          <ThemeToggle />
          <LogoutButton compact />
        </div>
      </div>
    </>
  );
}
