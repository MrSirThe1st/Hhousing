import Link from "next/link";
import CurrencyTotalStack from "../../../components/currency-total-stack";
import FinanceFilterForm from "../../../components/finance-filter-form";
import FinanceMonthlyChart from "../../../components/finance-monthly-chart";
import ReportingCurrencyConsolidated from "../../../components/reporting-currency-consolidated";
import { buildFinanceQueryString } from "../../../lib/finance-reporting";
import { loadReportsPageData } from "../../../lib/reports-page-data";
import { requireFinanceReportPageAccess } from "../../../lib/require-finance-report-access";

type ReportsPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ReportsPage({ searchParams }: ReportsPageProps): Promise<React.ReactElement> {
  const { session } = await requireFinanceReportPageAccess();

  const params = await searchParams;
  const data = await loadReportsPageData(session, params);
  const exportQuery = buildFinanceQueryString(data.filters);
  const csvHref = `/api/reports/finance/export${exportQuery.length > 0 ? `?${exportQuery}` : ""}`;
  const pdfHref = `/reports/finance/print${exportQuery.length > 0 ? `?${exportQuery}` : ""}`;

  return (
    <div id="reports-container" className="space-y-6 p-8">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#010a19]">Rapports</h1>
          <p className="mt-2 text-sm text-slate-500">
            Encaissements, dépenses, créances et cautions issus du grand livre, du {data.filters.from} au {data.filters.to}.
            Devise de reporting : {data.reportingCurrency}. Les totaux consolidés convertissent les devises avec les taux historiques. Les montants comptabilisés restent groupés par devise.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <a
            href={csvHref}
            className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Exporter CSV
          </a>
          <Link
            href={pdfHref}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg bg-[#0063fe] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0052d4]"
          >
            Exporter PDF
          </Link>
        </div>
      </div>

      <ReportingCurrencyConsolidated conversion={data.reportingConversion} />

      {!data.statement.receivableIdentityOk || !data.statement.depositIdentityOk ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          Le rapprochement d&apos;ouverture/clôture du grand livre n&apos;est pas tenu pour cette période.
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-slate-500">Revenus encaissés</p>
          <div className="mt-2"><CurrencyTotalStack totals={data.revenueDataset.revenueTotals} /></div>
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-slate-500">Dépenses</p>
          <div className="mt-2"><CurrencyTotalStack totals={data.expenseDataset.expenseTotals} /></div>
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-slate-500">Performance nette</p>
          <div className="mt-2"><CurrencyTotalStack totals={data.netTotals} /></div>
          <p className="mt-1 text-xs text-slate-500">Encaissé moins dépenses. Ce n&apos;est pas un cash reversé.</p>
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-slate-500">Créances de clôture</p>
          <div className="mt-2"><CurrencyTotalStack totals={data.statement.receivable.closing} /></div>
        </article>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-slate-500">Créances d&apos;ouverture</p>
          <div className="mt-2"><CurrencyTotalStack totals={data.statement.receivable.opening} size="sm" /></div>
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-slate-500">Cautions d&apos;ouverture</p>
          <div className="mt-2"><CurrencyTotalStack totals={data.statement.deposits.opening} size="sm" /></div>
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-slate-500">Cautions reçues / remboursées</p>
          <div className="mt-2"><CurrencyTotalStack totals={data.statement.deposits.periodCredits} size="sm" /></div>
          <div className="mt-2"><CurrencyTotalStack totals={data.statement.deposits.periodDebits} size="sm" tone="muted" /></div>
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-slate-500">Cautions de clôture (passif)</p>
          <div className="mt-2"><CurrencyTotalStack totals={data.statement.deposits.closing} size="sm" /></div>
        </article>
      </div>

      <FinanceFilterForm
        actionPath="/dashboard/reports"
        filters={data.filters}
        propertyOptions={data.propertyOptions}
        ownerOptions={data.ownerOptions}
      />

      <section className="grid gap-6 xl:grid-cols-2">
        <FinanceMonthlyChart
          buckets={data.revenueDataset.monthlyRevenue}
          emptyLabel="Aucune donnée de revenu à agréger sur cette période."
        />
        <FinanceMonthlyChart
          buckets={data.expenseDataset.monthlyExpenses}
          emptyLabel="Aucune dépense à agréger sur cette période."
        />
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[#010a19]">Lecture de vos biens</h2>
            <p className="mt-1 text-sm text-gray-500">Synthèse par bien, recalculée à chaque ouverture de page.</p>
          </div>
        </div>

        {data.revenueDataset.propertyRevenue.length === 0 && data.expenseDataset.propertyExpenses.length === 0 ? (
          <p className="mt-5 text-sm text-gray-500">Aucune donnée à agréger pour les filtres actifs.</p>
        ) : (
          <div className="mt-5 grid gap-4 xl:grid-cols-2">
            {data.propertySummary.map((property) => (
              <article key={property.propertyId ?? "general"} className="rounded-xl border border-gray-100 bg-gray-50 p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-medium text-[#010a19]">{property.propertyName}</p>
                    <p className="mt-1 text-sm text-gray-500">
                      {property.paymentCount} revenu(x) · {property.expenseCount} dépense(s)
                    </p>
                  </div>
                  <div className="text-right text-sm">
                    <p className="font-semibold text-[#010a19]">Rev: {property.revenueTotals.map((item) => `${item.amount.toLocaleString("fr-FR")} ${item.currencyCode}`).join(" • ") || "0"}</p>
                    <p className="mt-1 text-xs text-gray-500">Dép: {property.expenseTotals.map((item) => `${item.amount.toLocaleString("fr-FR")} ${item.currencyCode}`).join(" • ") || "0"}</p>
                    <p className="mt-1 text-xs font-medium text-gray-600">
                      Net: {property.netTotals.map((item) => `${item.amount.toLocaleString("fr-FR")} ${item.currencyCode}`).join(" • ") || "0"}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
