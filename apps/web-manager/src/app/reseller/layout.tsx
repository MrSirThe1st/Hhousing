import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import ThemeToggle from "../../components/theme-toggle";
import WorkspaceSwitcher from "../../components/workspace-switcher";
import { getServerAuthSession } from "../../lib/session";

export const metadata: Metadata = {
  title: "Espace partenaire — Revendeur"
};

export default async function ResellerLayout({
  children
}: {
  children: React.ReactNode;
}): Promise<React.ReactElement> {
  const session = await getServerAuthSession();

  if (session === null) {
    redirect("/login");
  }

  if (session.role !== "reseller_admin") {
    redirect("/dashboard");
  }

  return (
    <div className="flex min-h-dvh flex-col bg-gray-50 dark:bg-[#0a1120]">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0d1526]">
        <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 px-4 py-2 md:px-6">
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#010a19] dark:text-white">
              Espace partenaire
            </p>
            <p className="text-xs text-gray-500 dark:text-slate-400">
              Clients, offres et demandes de provisionnement
            </p>
          </div>
          <nav className="flex flex-wrap items-center gap-3 text-sm">
            <Link
              href="/reseller"
              className="text-slate-700 hover:underline dark:text-slate-200"
            >
              Clients
            </Link>
            <Link
              href="/reseller/packages"
              className="text-slate-700 hover:underline dark:text-slate-200"
            >
              Offres
            </Link>
            <Link
              href="/reseller/provisioning"
              className="text-slate-700 hover:underline dark:text-slate-200"
            >
              Provisionnement
            </Link>
            <Link
              href="/reseller/invitations"
              className="text-slate-700 hover:underline dark:text-slate-200"
            >
              Invitations
            </Link>
            <WorkspaceSwitcher currentKind="reseller" />
            <ThemeToggle />
          </nav>
        </div>
      </header>
      <main className="hh-fields workspace-page hh-workspace-content flex-1">{children}</main>
    </div>
  );
}
