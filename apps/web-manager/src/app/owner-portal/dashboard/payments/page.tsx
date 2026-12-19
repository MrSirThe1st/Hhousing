import { getOwnerPortalSession } from "@/lib/owner-portal/server-session";
import { loadOwnerPortfolio } from "@/lib/owner-portal/owner-portfolio";
import { buildOwnerPortfolioView } from "@/lib/owner-portal/owner-portfolio-view";
import CurrencyTotalStack from "@/components/currency-total-stack";

function formatCurrency(amount: number, currencyCode: string): string {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: currencyCode,
    maximumFractionDigits: 0
  }).format(amount);
}

function formatStatus(status: string): string {
  if (status === "paid") return "Payé";
  if (status === "pending") return "En attente";
  if (status === "overdue") return "En retard";
  return status;
}

export default async function OwnerPortalPaymentsPage(): Promise<React.ReactElement> {
  const session = await getOwnerPortalSession();
  if (session === null) {
    return <div className="text-sm text-slate-500">Session owner introuvable.</div>;
  }

  const view = buildOwnerPortfolioView(await loadOwnerPortfolio(session));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#010a19] dark:text-white">
          Paiements
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          L&apos;encaissé vient du grand livre. En attente et en retard restent un suivi opérationnel.
        </p>
      </div>

      <section className="grid gap-3 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Encaissé (grand livre)</p>
          <div className="mt-2"><CurrencyTotalStack totals={view.paidTotals} /></div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">En attente (ops)</p>
          <div className="mt-2"><CurrencyTotalStack totals={view.pendingTotals} /></div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">En retard (ops)</p>
          <div className="mt-2"><CurrencyTotalStack totals={view.overdueTotals} /></div>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
              <tr>
                <th className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wide">Bien</th>
                <th className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wide">Locataire</th>
                <th className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wide">Échéance</th>
                <th className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wide">Montant</th>
                <th className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wide">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {view.paymentRows.map((row) => (
                <tr key={row.payment.id}>
                  <td className="px-5 py-4">{row.propertyName}</td>
                  <td className="px-5 py-4">{row.lease?.tenantFullName ?? "Locataire non résolu"}</td>
                  <td className="px-5 py-4">{row.payment.dueDate}</td>
                  <td className="px-5 py-4">{formatCurrency(row.payment.amount, row.payment.currencyCode)}</td>
                  <td className="px-5 py-4">{formatStatus(row.payment.status)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
