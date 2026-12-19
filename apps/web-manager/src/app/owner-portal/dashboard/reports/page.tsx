import { getOwnerPortalSession } from "@/lib/owner-portal/server-session";
import { loadOwnerFinancialReport } from "@/lib/owner-portal/load-owner-financial-report";
import { normalizeFinanceFilters, formatCurrencySummary, buildFinanceQueryString } from "@/lib/finance-reporting";
import { redirectIfV1FeatureDeferred } from "@/lib/v1-deferred-feature-guard";
import CurrencyTotalStack from "@/components/currency-total-stack";
import ReportingCurrencyConsolidated from "@/components/reporting-currency-consolidated";
import Link from "next/link";
import { FinanceExportCapError } from "@/lib/finance-export-cap";

type OwnerReportsPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function OwnerPortalReportsPage({
  searchParams
}: OwnerReportsPageProps): Promise<React.ReactElement> {
  redirectIfV1FeatureDeferred("reports", "/owner-portal/dashboard");

  const session = await getOwnerPortalSession();
  if (session === null) {
    return <div className="text-sm text-slate-500">Session owner introuvable.</div>;
  }

  const params = await searchParams;
  const filters = normalizeFinanceFilters(params);
  let report;
  try {
    report = await loadOwnerFinancialReport(session, filters.from, filters.to, { includeLedger: true });
  } catch (error) {
    if (error instanceof FinanceExportCapError) {
      return <div className="text-sm text-rose-700">{error.message}</div>;
    }
    throw error;
  }
  if (session.accesses.length > 0 && report.scopes.length === 0) {
    return (
      <div className="text-sm text-rose-700">
        Les rapports propriétaire ne sont pas inclus dans l&apos;offre de cette organisation.
      </div>
    );
  }
  const query = buildFinanceQueryString({ ...filters, propertyId: null, ownerId: null });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#010a19] dark:text-white">
            Relevé propriétaire
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-400">
            Période {filters.from} → {filters.to}. Devise de reporting : {report.reportingCurrency}. Les totaux consolidés utilisent les taux historiques.
            La performance nette n&apos;est pas un cash reversé.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/owner-portal/reports/export?${query}`}
            className="rounded-lg bg-[#0063fe] px-4 py-2 text-sm font-semibold text-white"
          >
            Exporter CSV
          </a>
          <Link
            href={`/owner-portal/reports/print?${query}`}
            target="_blank"
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold"
          >
            Imprimer / PDF
          </Link>
        </div>
      </div>

      <form className="flex flex-wrap gap-3" method="get">
        <label className="text-sm">
          Du
          <input className="ml-2 rounded border px-2 py-1" type="date" name="from" defaultValue={filters.from} />
        </label>
        <label className="text-sm">
          Au
          <input className="ml-2 rounded border px-2 py-1" type="date" name="to" defaultValue={filters.to} />
        </label>
        <button className="rounded-lg border px-3 py-1 text-sm" type="submit">Filtrer</button>
      </form>

      <ReportingCurrencyConsolidated conversion={report.reportingConversion} />

      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs uppercase tracking-wide text-slate-500">Encaissé</p>
          <div className="mt-2"><CurrencyTotalStack totals={report.statement.collected} /></div>
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs uppercase tracking-wide text-slate-500">Dépenses</p>
          <div className="mt-2"><CurrencyTotalStack totals={report.statement.expenses} /></div>
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs uppercase tracking-wide text-slate-500">Performance nette</p>
          <div className="mt-2"><CurrencyTotalStack totals={report.statement.performanceNet} /></div>
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs uppercase tracking-wide text-slate-500">Créances de clôture</p>
          <div className="mt-2"><CurrencyTotalStack totals={report.statement.receivable.closing} /></div>
        </article>
      </section>

      <section className="grid gap-3 md:grid-cols-4">
        <article className="rounded-xl border p-4">
          <p className="text-xs uppercase text-slate-500">Créances d&apos;ouverture</p>
          <p className="mt-2 text-sm font-semibold">{formatCurrencySummary(report.statement.receivable.opening)}</p>
        </article>
        <article className="rounded-xl border p-4">
          <p className="text-xs uppercase text-slate-500">Cautions d&apos;ouverture</p>
          <p className="mt-2 text-sm font-semibold">{formatCurrencySummary(report.statement.deposits.opening)}</p>
        </article>
        <article className="rounded-xl border p-4">
          <p className="text-xs uppercase text-slate-500">Cautions reçues / remboursées</p>
          <p className="mt-2 text-sm font-semibold">{formatCurrencySummary(report.statement.deposits.periodCredits)}</p>
          <p className="mt-1 text-sm">{formatCurrencySummary(report.statement.deposits.periodDebits)}</p>
        </article>
        <article className="rounded-xl border p-4">
          <p className="text-xs uppercase text-slate-500">Cautions de clôture</p>
          <p className="mt-2 text-sm font-semibold">{formatCurrencySummary(report.statement.deposits.closing)}</p>
        </article>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b px-6 py-5">
          <h2 className="text-lg font-semibold">Encaissements et change historique</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-slate-500">
              <tr>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Bien</th>
                <th className="px-5 py-3">Locataire</th>
                <th className="px-5 py-3">Montant comptabilisé</th>
                <th className="px-5 py-3">Change historique</th>
              </tr>
            </thead>
            <tbody>
              {report.revenueLedger.map((row) => (
                <tr key={row.paymentId} className="border-b">
                  <td className="px-5 py-3">{row.paidDate}</td>
                  <td className="px-5 py-3">{row.propertyName}</td>
                  <td className="px-5 py-3">{row.tenantName}</td>
                  <td className="px-5 py-3">{row.amount.toLocaleString("fr-FR")} {row.currencyCode}</td>
                  <td className="px-5 py-3">
                    {row.originalAmount !== null && row.originalCurrencyCode
                      ? `${row.originalAmount.toLocaleString("fr-FR")} ${row.originalCurrencyCode}`
                      : "—"}
                    {row.appliedRate !== null ? ` · taux ${row.appliedRate}` : ""}
                    {row.convertedAmount !== null ? ` · converti ${row.convertedAmount}` : ""}
                    {row.rateSelectedAtIso ? ` · ${row.rateSelectedAtIso}` : ""}
                    {row.invoiceRemainingAmount !== null && row.invoiceCurrencyCode
                      ? ` · reste facture ${row.invoiceRemainingAmount.toLocaleString("fr-FR")} ${row.invoiceCurrencyCode}`
                      : ""}
                    {row.fxMismatch ? " · écart non rapproché" : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b px-6 py-5">
          <h2 className="text-lg font-semibold">Dépenses</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-slate-500">
              <tr>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Libellé</th>
                <th className="px-5 py-3">Bien</th>
                <th className="px-5 py-3">Montant</th>
              </tr>
            </thead>
            <tbody>
              {report.expenseLedger.map((row) => (
                <tr key={row.expenseId} className="border-b">
                  <td className="px-5 py-3">{row.expenseDate}</td>
                  <td className="px-5 py-3">{row.title}</td>
                  <td className="px-5 py-3">{row.propertyName}</td>
                  <td className="px-5 py-3">{row.amount.toLocaleString("fr-FR")} {row.currencyCode}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
