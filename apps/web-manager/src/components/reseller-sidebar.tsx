"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import LogoutButton from "./logout-button";
import { SIDEBAR_SET_COLLAPSED_EVENT, SIDEBAR_STORAGE_KEY } from "./sidebar-collapse";
import { SidebarIcon, type IconName } from "./sidebar-icons";
import SidebarToggleButton from "./sidebar-toggle-button";

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  exact?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/reseller", label: "Tableau de bord", icon: "dashboard", exact: true },
  { href: "/reseller/clients", label: "Clients", icon: "clients" },
  { href: "/reseller/users", label: "Utilisateurs", icon: "team" },
  { href: "/reseller/packages", label: "Offres", icon: "payments" },
  { href: "/reseller/subscriptions", label: "Abonnements", icon: "revenues" },
  { href: "/reseller/invitations", label: "Invitations", icon: "messages" },
  { href: "/reseller/reports", label: "Rapports", icon: "reports" },
  { href: "/reseller/activity", label: "Journal d'activité", icon: "audit" },
  { href: "/reseller/settings", label: "Paramètres", icon: "settings" }
];

export default function ResellerSidebar({
  displayName,
  logoUrl,
  primaryColor
}: {
  displayName: string;
  logoUrl: string | null;
  primaryColor: string;
}): React.ReactElement {
  const pathname = usePathname();
  const [isCollapsed, setIsCollapsed] = useState(false);

  useEffect(() => {
    const storedState = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (storedState === "1") {
      setIsCollapsed(true);
    }
    function handleSetCollapsed(event: Event): void {
      const customEvent = event as CustomEvent<{ isCollapsed?: boolean }>;
      if (typeof customEvent.detail?.isCollapsed === "boolean") {
        setIsCollapsed(customEvent.detail.isCollapsed);
      }
    }
    window.addEventListener(SIDEBAR_SET_COLLAPSED_EVENT, handleSetCollapsed as EventListener);
    return () => {
      window.removeEventListener(SIDEBAR_SET_COLLAPSED_EVENT, handleSetCollapsed as EventListener);
    };
  }, []);

  useEffect(() => {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, isCollapsed ? "1" : "0");
  }, [isCollapsed]);

  const initials = displayName
    .split(" ")
    .map((part) => part[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <aside
      className={`hidden md:flex h-full shrink-0 flex-col overflow-hidden bg-white text-[#010a19] transition-[width] duration-300 dark:bg-[#0d1526] dark:text-slate-100 ${
        isCollapsed ? "w-14" : "w-56"
      }`}
    >
      <div className="flex h-14 shrink-0 items-center gap-1 border-b border-slate-200 px-2 dark:border-slate-800">
        {isCollapsed ? (
          <div className="flex w-full items-center justify-center">
            <SidebarToggleButton />
          </div>
        ) : (
          <>
            <div className="flex min-w-0 flex-1 items-center gap-2.5 px-1.5 py-1">
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoUrl} alt="" className="h-7 w-7 shrink-0 rounded-md object-contain" />
              ) : (
                <div
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold uppercase text-white"
                  style={{ backgroundColor: primaryColor }}
                >
                  {initials || "RS"}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold leading-tight text-[#10213d] dark:text-slate-100">
                  {displayName}
                </p>
                <p className="truncate text-[11px] leading-tight text-slate-500 dark:text-slate-400">
                  Administration
                </p>
              </div>
            </div>
            <SidebarToggleButton />
          </>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col border-r border-slate-200 dark:border-slate-800">
        <nav className="flex-1 overflow-y-auto px-2 py-3">
          <div className="space-y-0.5">
            {NAV_ITEMS.map((item) => {
              const isActive = item.exact
                ? pathname === item.href
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`group flex items-center ${isCollapsed ? "justify-center px-1.5" : "gap-2.5 px-2.5"} rounded-md py-2.5 text-sm font-medium leading-none transition-colors ${
                    isActive
                      ? "bg-[#f2f6fb] text-[#0f2748] dark:bg-slate-800 dark:text-white"
                      : "text-[#243b5a] hover:bg-slate-50 hover:text-[#010a19] dark:text-slate-300 dark:hover:bg-slate-800/60 dark:hover:text-white"
                  }`}
                  aria-label={isCollapsed ? item.label : undefined}
                  title={isCollapsed ? item.label : undefined}
                >
                  <span
                    className={`relative flex shrink-0 items-center justify-center ${
                      isActive ? "text-[#0063fe]" : "text-slate-500 dark:text-slate-400"
                    }`}
                    style={isActive ? { color: primaryColor } : undefined}
                  >
                    <SidebarIcon name={item.icon} active={isActive} className="h-5 w-5" />
                  </span>
                  {!isCollapsed ? <span className="min-w-0 flex-1 truncate">{item.label}</span> : null}
                </Link>
              );
            })}
          </div>
        </nav>
        <div className={`border-t border-slate-200 py-2 dark:border-slate-800 ${isCollapsed ? "flex justify-center px-1.5" : "px-2"}`}>
          {isCollapsed ? (
            <LogoutButton compact />
          ) : (
            <div className="[&>div]:w-full [&_button]:w-full">
              <LogoutButton />
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
