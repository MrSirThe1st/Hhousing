import { getOwnerPortalSession } from "@/lib/owner-portal/server-session";
import { loadOwnerPortfolio } from "@/lib/owner-portal/owner-portfolio";
import { buildOwnerPortfolioView } from "@/lib/owner-portal/owner-portfolio-view";
import OwnerPortalOverviewCharts from "@/components/owner-portal/overview-charts";
import CurrencyTotalStack from "@/components/currency-total-stack";
import { formatCurrencySummary } from "@/lib/finance-reporting";
import { addCurrencyTotals } from "@hhousing/domain";
import Link from "next/link";
import ReportingCurrencyConsolidated from "@/components/reporting-currency-consolidated";

function formatPercent(value: number): string {
  return `${Math.round(value)}%`;
}

export default async function OwnerPortalDashboardPage(): Promise<React.ReactElement> {
  const session = await getOwnerPortalSession();
  if (session === null) {
    return <div className="text-sm text-slate-500">Session owner introuvable.</div>;
  }

  const portfolio = await loadOwnerPortfolio(session);
  const view = buildOwnerPortfolioView(portfolio);
  const occupancyRate =
    view.unitCount === 0 ? 0 : Math.round((view.occupiedUnitCount / view.unitCount) * 100);
  const monthlyChartsReady = view.monthlyCollectedConverted.every((row) => row.amount !== null);
  const propertyChartsReady = view.propertyRows.every(
    (row) =>
      row.paidTotals.length === 0 || typeof view.propertyCollectedConverted[row.property.id] === "number"
  );
  const collectedConverted = view.reportingConversion.collected;
  const conversionAvailable =
    view.reportingConversion.available &&
    collectedConverted !== null &&
    monthlyChartsReady &&
    propertyChartsReady;
  const propertyIncome = [...view.propertyRows]
    .map((row) => ({
      name: row.property.name,
      amount: view.propertyCollectedConverted[row.property.id] ?? 0,
      totals: row.paidTotals
    }))
    .sort((left, right) => right.amount - left.amount);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#010a19] dark:text-white">
          Vue générale
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Synthèse du grand livre pour la période {portfolio.report.from} → {portfolio.report.to}.
          Devise de reporting : {view.reportingCurrency}. Les graphiques consolidés convertissent aux taux historiques ; les cartes restent groupées par devise.
        </p>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-5 dark:border-slate-800 dark:bg-[#0d1526]">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Biens</p>
          <p className="mt-2 text-2xl font-semibold">{view.propertyCount}</p>
          <p className="mt-1.5 text-sm text-slate-600">{view.unitCount} unité(s) suivie(s)</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-5 dark:border-slate-800 dark:bg-[#0d1526]">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Occupation</p>
          <p className="mt-2 text-2xl font-semibold">{formatPercent(occupancyRate)}</p>
          <p className="mt-1.5 text-sm text-slate-600">{view.occupiedUnitCount} unité(s) occupée(s)</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-5 dark:border-slate-800 dark:bg-[#0d1526]">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Encaisse</p>
          <div className="mt-2"><CurrencyTotalStack totals={view.paidTotals} /></div>
          <p className="mt-1.5 text-sm text-slate-600">Encaissements (grand livre)</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-5 dark:border-slate-800 dark:bg-[#0d1526]">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">À suivre</p>
          <div className="mt-2"><CurrencyTotalStack totals={addCurrencyTotals(view.pendingTotals, view.overdueTotals)} /></div>
          <p className="mt-1.5 text-sm text-slate-600">En attente + en retard (ops, hors total d&apos;encaissement)</p>
        </div>
      </section>

      <ReportingCurrencyConsolidated conversion={view.reportingConversion} />

      {conversionAvailable ? (
        <OwnerPortalOverviewCharts
          occupiedUnits={view.occupiedUnitCount}
          units={view.unitCount}
          occupancyRate={occupancyRate}
          currencyCode={view.reportingCurrency}
          paidAmount={collectedConverted ?? 0}
          pendingAmount={0}
          overdueAmount={0}
          monthlyIncome={view.monthlyCollectedConverted.map((row) => ({
            period: row.month,
            label: view.monthlyIncomeRows.find((item) => item.period === row.month)?.label ?? row.month,
            amount: row.amount as number
          }))}
          propertyIncome={propertyIncome.map((row) => ({ name: row.name, amount: row.amount }))}
        />
      ) : (
        <p className="text-sm text-slate-500">
          Les graphiques consolidés sont masqués tant que la conversion historique n&apos;est pas disponible.
        </p>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0d1526]">
        <h2 className="text-lg font-semibold text-[#010a19] dark:text-white">Accès rapide</h2>
        <div className="mt-5 grid gap-3 md:grid-cols-3">
          <Link href="/owner-portal/dashboard/properties" className="rounded-lg border border-slate-200 px-4 py-4">
            <p className="text-sm font-semibold">Biens</p>
          </Link>
          <Link href="/owner-portal/dashboard/payments" className="rounded-lg border border-slate-200 px-4 py-4">
            <p className="text-sm font-semibold">Paiements</p>
          </Link>
          <Link href="/owner-portal/dashboard/reports" className="rounded-lg border border-slate-200 px-4 py-4">
            <p className="text-sm font-semibold">Rapports</p>
          </Link>
        </div>
      </section>

      <p className="text-xs text-slate-500">
        Performance nette : {formatCurrencySummary(view.performanceTotals)}
      </p>
    </div>
  );
}
