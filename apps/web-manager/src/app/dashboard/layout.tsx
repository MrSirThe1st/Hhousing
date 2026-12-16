import React, { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Sidebar from "../../components/sidebar";
import BottomNavigation from "../../components/bottom-navigation";
import FloatingActionButton from "../../components/floating-action-button";
import OrganizationSwitcher from "../../components/organization-switcher";
import { getDashboardRequestContext } from "../../lib/dashboard-request-context";
import { getServerAuthSession } from "../../lib/session";
import { getServerOperatorContext } from "../../lib/operator-context";
import { isIndividualExperience } from "../../lib/platform-experience";
import DashboardAccountMenu from "../../components/dashboard-account-menu";
import WorkspaceSwitcher from "../../components/workspace-switcher";
import DashboardOverdueBillingBanner from "./dashboard-overdue-billing-banner";
import { getEnabledCoreModulesForOrganization } from "../../api/entitlements/require-module-entitlement";
import { createRepositoryFromEnv } from "../api/shared";

export const metadata: Metadata = {
  title: "hhousing — Tableau de bord",
};

function getRoleLabel(role: "landlord" | "property_manager" | "platform_admin"): string {
  if (role === "landlord") {
    return "Bailleur";
  }

  if (role === "property_manager") {
    return "Gestionnaire";
  }

  return "Administrateur plateforme";
}

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}): Promise<React.ReactElement> {
  const session = await getServerAuthSession();

  if (session === null) {
    redirect("/login");
  }

  if (session.role === "tenant") {
    redirect("/account-type");
  }

  if (session.role === "marketplace_user") {
    redirect("/account-type");
  }

  if (session.role === "platform_admin") {
    redirect("/admin");
  }

  if (session.role === "reseller_admin") {
    redirect("/reseller");
  }

  if (!session.organizationId) {
    redirect("/account-type");
  }

  const context = await getDashboardRequestContext();
  if (context === null) {
    redirect("/account-type");
  }

  const { access: sidebarAccess, organization } = context;

  // Keep the shell critical path thin: badges load client-side via
  // /api/sidebar/badge-counts; billing banner streams in Suspense.
  const [operatorContext, enabledCoreModules] = await Promise.all([
    getServerOperatorContext(context.session),
    getEnabledCoreModulesForOrganization(context.session.organizationId)
  ]);
  const isIndividual = isIndividualExperience(operatorContext.experience);
  const roleLabel = getRoleLabel(
    context.session.role === "landlord" || context.session.role === "property_manager"
      ? context.session.role
      : "property_manager"
  );

  const switcherOptions: { organizationId: string; name: string }[] = [];
  if (context.session.memberships.length > 1) {
    const orgRepo = createRepositoryFromEnv();
    if (orgRepo.success) {
      const orgs = await Promise.all(
        context.session.memberships.map(async (membership) => {
          try {
            const org = await orgRepo.data.getOrganizationById(membership.organizationId);
            return {
              organizationId: membership.organizationId,
              name: org?.name ?? membership.organizationId
            };
          } catch {
            return {
              organizationId: membership.organizationId,
              name: membership.organizationId
            };
          }
        })
      );
      switcherOptions.push(...orgs);
    }
  }

  return (
    <div className="flex flex-col md:flex-row h-screen bg-gray-50 overflow-hidden w-full max-w-full dark:bg-[#0a1120]">
      <Sidebar
        currentRoleLabel={roleLabel}
        access={sidebarAccess}
        isIndividualExperience={isIndividual}
        initialOrganization={organization}
        enabledCoreModules={
          enabledCoreModules == null ? null : Array.from(enabledCoreModules)
        }
      />
      <main className="flex-1 overflow-y-auto pb-32 md:pb-0 min-w-0 max-w-full overflow-x-hidden">
        <div className="sticky top-0 z-10 flex h-14 items-center border-b border-slate-200 bg-white px-4 md:px-6 dark:border-slate-800 dark:bg-[#0d1526]">
          <div className="flex w-full items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#010a19] dark:text-white">Mon espace</p>
              <p className="text-xs md:text-sm text-gray-500 line-clamp-1 md:line-clamp-none dark:text-slate-400">
                {isIndividual
                  ? "Gérez vos biens, locataires et paiements depuis un espace simplifié."
                  : "Tous vos biens au même endroit. Filtrez par propriétaire pour voir un client à la fois."}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <WorkspaceSwitcher />
              {switcherOptions.length > 1 ? (
                <OrganizationSwitcher
                  currentOrganizationId={context.session.organizationId}
                  options={switcherOptions}
                />
              ) : null}
              <div className="hidden md:block">
                <DashboardAccountMenu
                  organizationProfileHref={
                    sidebarAccess.manageOrganization || isIndividual
                      ? "/dashboard/profile?tab=organisation"
                      : "/dashboard/profile"
                  }
                />
              </div>
            </div>
          </div>
        </div>
        <Suspense fallback={null}>
          <DashboardOverdueBillingBanner
            organizationId={context.session.organizationId}
            organization={organization}
            enabled={sidebarAccess.billing}
          />
        </Suspense>
        {children}
      </main>
      <Suspense fallback={null}>
        <BottomNavigation
          access={sidebarAccess}
          currentRoleLabel={roleLabel}
          isIndividualExperience={isIndividual}
        />
      </Suspense>
      <FloatingActionButton access={sidebarAccess} />
    </div>
  );
}
