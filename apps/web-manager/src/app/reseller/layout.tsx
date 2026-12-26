import React, { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import DashboardAccountMenu from "../../components/dashboard-account-menu";
import ResellerBottomNavigation from "../../components/reseller-bottom-navigation";
import ResellerSidebar from "../../components/reseller-sidebar";
import ThemeToggle from "../../components/theme-toggle";
import WorkspaceSwitcher from "../../components/workspace-switcher";
import { getRequestBrandPresentation } from "../../lib/brand/get-request-brand-presentation";
import { getServerAuthSession } from "../../lib/session";
import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";

export const metadata: Metadata = {
  title: "Administration partenaire"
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

  const brand = await getRequestBrandPresentation();
  let displayName = brand.displayName;
  let logoUrl = brand.logoUrl;
  let primaryColor = brand.primaryColor;
  try {
    const repo = createBrandResellerRepositoryFromEnv(process.env);
    const reseller = await repo.getResellerById(session.resellerId);
    if (reseller?.displayName) {
      displayName = reseller.displayName;
    }
    if (reseller?.logoUrl) {
      logoUrl = reseller.logoUrl;
    }
    if (reseller?.primaryColor) {
      primaryColor = reseller.primaryColor;
    }
  } catch {
    // Keep host brand chrome if reseller profile columns are unavailable.
  }

  return (
    <div className="flex h-dvh w-full max-w-full flex-col overflow-hidden bg-gray-50 md:flex-row dark:bg-[#0a1120]">
      <ResellerSidebar
        displayName={displayName}
        logoUrl={logoUrl}
        primaryColor={primaryColor}
      />
      <main className="hh-fields hh-workspace-scroll min-w-0 max-w-full flex-1 overflow-y-auto overflow-x-hidden pb-32 md:pb-0">
        <div className="sticky top-0 z-10 flex h-14 items-center border-b border-slate-200 bg-white px-4 md:px-6 dark:border-slate-800 dark:bg-[#0d1526]">
          <div className="flex w-full items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#010a19] dark:text-white">{displayName}</p>
              <p className="line-clamp-1 text-xs text-gray-500 md:line-clamp-none md:text-sm dark:text-slate-400">
                Administration commerciale
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <WorkspaceSwitcher currentKind="reseller" />
              <div className="hidden md:block">
                <ThemeToggle />
              </div>
              <DashboardAccountMenu
                organizationProfileHref="/reseller/settings"
                organizationProfileLabel="Paramètres"
              />
            </div>
          </div>
        </div>
        <div className="workspace-page hh-workspace-content">{children}</div>
      </main>
      <Suspense fallback={null}>
        <ResellerBottomNavigation displayName={displayName} />
      </Suspense>
    </div>
  );
}
