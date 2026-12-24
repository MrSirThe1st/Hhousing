import EmptyState from "@/components/empty-state";
import { frenchDate } from "@/lib/display-date";
import UiIcon from "@/components/ui-icon";
import DateInput from "@/components/date-input";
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
      <div className="workspace-heading">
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
            className="hh-btn hh-btn-primary"
          >
            <UiIcon name="download" /> Exporter CSV
          </a>
          <Link
            href={`/owner-portal/reports/print?${query}`}
            target="_blank"
            className="hh-btn hh-btn-outline"
          >
            Imprimer / PDF
          </Link>
        </div>
      </div>

      <form className="flex flex-wrap gap-3" method="get">
        <label className="text-sm">
          Du
          <DateInput className="w-full" name="from" defaultValue={filters.from} />
        </label>
        <label className="text-sm">
          Au
          <DateInput className="w-full" name="to" defaultValue={filters.to} />
        </label>
        <button className="hh-btn hh-btn-outline" type="submit"><UiIcon name="filter" /> Filtrer</button>
      </form>

      <ReportingCurrencyConsolidated conversion={report.reportingConversion} />

      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <article className="hh-card hh-kpi">
          <p className="text-xs uppercase tracking-wide text-slate-500">Encaissé</p>
          <div className="mt-2"><CurrencyTotalStack totals={report.statement.collected} /></div>
        </article>
        <article className="hh-card hh-kpi">
          <p className="text-xs uppercase tracking-wide text-slate-500">Dépenses</p>
          <div className="mt-2"><CurrencyTotalStack totals={report.statement.expenses} /></div>
        </article>
        <article className="hh-card hh-kpi">
          <p className="text-xs uppercase tracking-wide text-slate-500">Performance nette</p>
          <div className="mt-2"><CurrencyTotalStack totals={report.statement.performanceNet} /></div>
        </article>
        <article className="hh-card hh-kpi">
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
          <p className="text-xs uppercase text-slate-500">Garanties locatives d&apos;ouverture</p>
          <p className="mt-2 text-sm font-semibold">{formatCurrencySummary(report.statement.deposits.opening)}</p>
        </article>
        <article className="rounded-xl border p-4">
          <p className="text-xs uppercase text-slate-500">Garanties locatives reçues / remboursées</p>
          <p className="mt-2 text-sm font-semibold">{formatCurrencySummary(report.statement.deposits.periodCredits)}</p>
          <p className="mt-1 text-sm">{formatCurrencySummary(report.statement.deposits.periodDebits)}</p>
        </article>
        <article className="rounded-xl border p-4">
          <p className="text-xs uppercase text-slate-500">Garanties locatives de clôture</p>
          <p className="mt-2 text-sm font-semibold">{formatCurrencySummary(report.statement.deposits.closing)}</p>
        </article>
      </section>

      <section className="hh-table-frame overflow-hidden">
        <div className="border-b px-6 py-5">
          <h2 className="text-lg font-semibold">Encaissements et change historique</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="hh-table">
            <thead className="border-b bg-slate-50 text-slate-500">
              <tr>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Bien</th>
                <th className="px-5 py-3">Locataire</th>
                <th className="hh-number px-5 py-3">Montant comptabilisé</th>
                <th className="px-5 py-3">Change historique</th>
              </tr>
            </thead>
            <tbody>
              {report.revenueLedger.length === 0 && (
                <tr><td colSpan={5}><EmptyState title="Aucun revenu sur cette période" /></td></tr>
              )}
              {report.revenueLedger.map((row) => (
                <tr key={row.paymentId} className="border-b">
                  <td className="px-5 py-3">{frenchDate(row.paidDate)}</td>
                  <td className="px-5 py-3">{row.propertyName}</td>
                  <td className="px-5 py-3">{row.tenantName}</td>
                  <td className="hh-number px-5 py-3">{row.amount.toLocaleString("fr-FR")} {row.currencyCode}</td>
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

      <section className="hh-table-frame overflow-hidden">
        <div className="border-b px-6 py-5">
          <h2 className="text-lg font-semibold">Dépenses</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="hh-table">
            <thead className="border-b bg-slate-50 text-slate-500">
              <tr>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Libellé</th>
                <th className="px-5 py-3">Bien</th>
                <th className="hh-number px-5 py-3">Montant</th>
              </tr>
            </thead>
            <tbody>
              {report.expenseLedger.length === 0 && (
                <tr><td colSpan={4}><EmptyState title="Aucune dépense sur cette période" /></td></tr>
              )}
              {report.expenseLedger.map((row) => (
                <tr key={row.expenseId} className="border-b">
                  <td className="px-5 py-3">{frenchDate(row.expenseDate)}</td>
                  <td className="px-5 py-3">{row.title}</td>
                  <td className="px-5 py-3">{row.propertyName}</td>
                  <td className="hh-number px-5 py-3">{row.amount.toLocaleString("fr-FR")} {row.currencyCode}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
