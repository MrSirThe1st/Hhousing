"use client";

import { PendingButton } from "@/components/universal-loading-state";
import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useAccountExit } from "./account-exit-actions";
import { useTheme } from "../contexts/theme-context";

type DashboardAccountMenuProps = {
  organizationProfileHref?: string;
  organizationProfileLabel?: string;
  /** Compact trigger for tight headers / mobile drawers. */
  compact?: boolean;
  publicAccount?: { email?: string; href: string; label: string };
};

export default function DashboardAccountMenu({
  organizationProfileHref = "/dashboard/profile?tab=organisation",
  organizationProfileLabel = "Organisation",
  compact = false,
  publicAccount
}: DashboardAccountMenuProps): React.ReactElement {
  const { exit, pending, error } = useAccountExit();
  const { theme, toggleTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const menuId = useId();
  const isDark = theme === "dark";

  useEffect(() => {
    if (!open) {
      return;
    }

    function handlePointerDown(event: MouseEvent | TouchEvent): void {
      const target = event.target;
      if (!(target instanceof Node)) {
        return;
      }
      if (rootRef.current && !rootRef.current.contains(target)) {
        setOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-haspopup={publicAccount ? undefined : "menu"}
        aria-expanded={open}
        aria-controls={menuId}
        title="Compte"
        aria-label="Menu compte"
        className={`inline-flex shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:text-white ${
          compact ? "h-9 w-9" : "h-8 w-8"
        }`}
      >
        <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" aria-hidden="true">
          <circle cx="12" cy="8" r="3.25" stroke="currentColor" strokeWidth="1.8" />
          <path
            d="M5.5 19c0-3.1 2.9-5.5 6.5-5.5s6.5 2.4 6.5 5.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      </button>

      {open ? (
        <div
          id={menuId}
          role={publicAccount ? undefined : "menu"}
          className="absolute right-0 top-full z-50 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg shadow-slate-200/60 dark:border-slate-700 dark:bg-[#0d1526] dark:shadow-black/30"
        >
          {publicAccount ? (
            <>
              {publicAccount.email ? <p className="break-all px-3.5 py-2 text-xs text-slate-600 dark:text-slate-300">{publicAccount.email}</p> : null}
              <Link href={publicAccount.href} onClick={() => setOpen(false)}
                className="hh-menu-item px-3.5 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-50 dark:text-white dark:hover:bg-slate-800">
                {publicAccount.label}
              </Link>
              <PendingButton type="button" pending={pending === "/login"} disabled={pending !== null}
                className="hh-menu-item w-full px-3.5 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                onClick={() => void exit("/login")}>
                Changer de compte
              </PendingButton>
            </>
          ) : (
            <>
              <Link
                href={organizationProfileHref}
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 px-3.5 py-2.5 text-sm text-slate-700 transition hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/70"
              >
                <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true">
                  <path
                    d="M4.5 19.5V8.8L12 4.5l7.5 4.3v10.7"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                  <path d="M9.5 19.5v-5h5v5" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                </svg>
                {organizationProfileLabel}
              </Link>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  toggleTheme();
                  setOpen(false);
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm text-slate-700 transition hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/70"
              >
                {isDark ? (
                  <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true">
                    <circle cx="12" cy="12" r="4.2" stroke="currentColor" strokeWidth="1.8" />
                    <path
                      d="M12 2.5v2.2M12 19.3v2.2M4.2 4.2l1.6 1.6M18.2 18.2l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.2 19.8l1.6-1.6M18.2 5.8l1.6-1.6"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true">
                    <path
                      d="M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a7 7 0 0 0 10.7 10.7Z"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
                {isDark ? "Mode clair" : "Mode sombre"}
              </button>
            </>
          )}

          <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

          <PendingButton pending={pending === (publicAccount ? "/" : "/login")}
            type="button"
            role={publicAccount ? undefined : "menuitem"}
            onClick={() => void exit(publicAccount ? "/" : "/login")}
            disabled={pending !== null}
            className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm text-rose-600 transition hover:bg-rose-50 disabled:opacity-60 dark:text-rose-400 dark:hover:bg-rose-950/40"
          >
            <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4 shrink-0" aria-hidden="true">
              <path
                d="M9 20.5H6.5A2.5 2.5 0 0 1 4 18V6a2.5 2.5 0 0 1 2.5-2.5H9"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M16.5 15.5 21 12l-4.5-3.5M21 12H10"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg> Se déconnecter
          </PendingButton>
          {error ? <p role="alert" className="px-3.5 py-2 text-xs text-rose-600 dark:text-rose-400">{error}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
