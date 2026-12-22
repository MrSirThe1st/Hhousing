import EmptyState from "@/components/empty-state";
import { getOwnerPortalSession } from "@/lib/owner-portal/server-session";
import { loadOwnerPortfolio } from "@/lib/owner-portal/owner-portfolio";
import { buildOwnerPortfolioView } from "@/lib/owner-portal/owner-portfolio-view";
import { formatCurrencySummary } from "@/lib/finance-reporting";

export default async function OwnerPortalPropertiesPage(): Promise<React.ReactElement> {
  const session = await getOwnerPortalSession();
  if (session === null) {
    return <div className="text-sm text-slate-500">Session owner introuvable.</div>;
  }

  const portfolio = await loadOwnerPortfolio(session);
  const view = buildOwnerPortfolioView(portfolio);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#010a19] dark:text-white">
          Mes biens
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-400">
          Encaissements et performance par bien, période {portfolio.report.from} → {portfolio.report.to}.
        </p>
      </div>

      <section className="hh-table-frame overflow-hidden">
        <div className="overflow-x-auto">
          <table className="hh-table">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-900/40">
              <tr>
                <th className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wide">Bien</th>
                <th className="hh-number px-5 py-3.5 text-xs font-semibold uppercase tracking-wide">Logements</th>
                <th className="hh-number px-5 py-3.5 text-xs font-semibold uppercase tracking-wide">Baux actifs</th>
                <th className="hh-number px-5 py-3.5 text-xs font-semibold uppercase tracking-wide">Encaisse</th>
                <th className="hh-number px-5 py-3.5 text-xs font-semibold uppercase tracking-wide">Dépenses</th>
                <th className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wide">Performance</th>
                <th className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wide">À suivre (ops)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {view.propertyRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-sm text-slate-500">
                    <EmptyState title="Aucun bien dans votre périmètre" />
                  </td>
                </tr>
              ) : (
                view.propertyRows.map((row) => (
                  <tr key={row.property.id}>
                    <td className="px-5 py-4 font-semibold">{row.property.name}</td>
                    <td className="hh-number px-5 py-4">{row.occupiedUnits}/{row.units.length} occupée(s)</td>
                    <td className="hh-number px-5 py-4">{row.activeLeases}</td>
                    <td className="hh-number px-5 py-4">{formatCurrencySummary(row.paidTotals)}</td>
                    <td className="hh-number px-5 py-4">{formatCurrencySummary(row.expenseTotals)}</td>
                    <td className="px-5 py-4">{formatCurrencySummary(row.performanceTotals)}</td>
                    <td className="px-5 py-4">{formatCurrencySummary(row.pendingTotals)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
