import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";
import type { Organization } from "@hhousing/domain";
import ReportPrintTrigger from "../../../../components/report-print-trigger";
import {
  buildFinanceQueryString,
  buildMonthlyNetBuckets,
  buildPropertyFinanceSummary,
  formatCurrencySummary,
  formatExpenseCategory
} from "../../../../lib/finance-reporting";
import { loadFinanceExportDatasets } from "../../../../lib/finance-export-data";
import ReportingCurrencyConsolidated from "../../../../components/reporting-currency-consolidated";
import { createRepositoryFromEnv } from "../../../api/shared";
import { redirectIfV1FeatureDeferred } from "../../../../lib/v1-deferred-feature-guard";
import { sanitizeBrandAccentColor } from "../../../../lib/invoices/invoice-document";
import { requireFinanceReportPageAccess } from "../../../../lib/require-finance-report-access";
import { FinanceExportCapError } from "../../../../lib/finance-export-cap";

type PrintReportPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function PrintReportPage({ searchParams }: PrintReportPageProps): Promise<React.ReactElement> {
  const { session } = await requireFinanceReportPageAccess();

  redirectIfV1FeatureDeferred("reports");

  const params = await searchParams;
  let exportData;
  try {
    exportData = await loadFinanceExportDatasets(session, params);
  } catch (error) {
    if (error instanceof FinanceExportCapError) {
      return <div className="p-8 text-sm text-rose-700">{error.message}</div>;
    }
    throw error;
  }

  const { filters, revenueDataset, expenseDataset, statement, reportingCurrency, reportingConversion } = exportData;
  const query = buildFinanceQueryString(filters);
  const backHref = `/dashboard/reports${query.length > 0 ? `?${query}` : ""}`;
  const propertySummary = buildPropertyFinanceSummary(revenueDataset, expenseDataset);
  const monthlyNet = buildMonthlyNetBuckets(revenueDataset, expenseDataset);

  const repositoryResult = createRepositoryFromEnv();
  const organization: Organization | null = repositoryResult.success
    ? await repositoryResult.data.getOrganizationById(session.organizationId)
    : null;

  let brandPrimaryColor: string | null = null;
  let brandName: string | null = null;
  if (organization?.brandId) {
    try {
      const brandRepo = createBrandResellerRepositoryFromEnv(process.env);
      const brand = await brandRepo.getBrandById(organization.brandId);
      brandPrimaryColor = brand?.primaryColor ?? null;
      brandName = brand?.displayName ?? null;
    } catch {
      brandPrimaryColor = null;
    }
  }
  const accent = sanitizeBrandAccentColor(brandPrimaryColor, "#0063fe");

  return (
    <div className="min-h-screen bg-white px-6 py-8 text-[#010a19] print:p-0">
      <div className="mx-auto max-w-5xl">
        <ReportPrintTrigger backHref={backHref} />

        <section className="border-b border-gray-200 pb-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p
                className="text-xs font-semibold uppercase tracking-[0.22em]"
                style={{ color: accent }}
              >
                {brandName ?? "Haraka Property"} · Rapport imprimable
              </p>
              <h1 className="mt-2 text-3xl font-semibold">Rapport financier</h1>
              <p className="mt-2 text-sm text-gray-600">
                Période du {filters.from} au {filters.to}
              </p>
              <p className="mt-1 text-sm text-gray-500">
                Devise de reporting : {reportingCurrency}. Totaux consolidés convertis aux taux historiques ; historique comptabilisé non réécrit.
              </p>
            </div>
            {organization ? (
              <div className="max-w-xs text-right">
                {organization.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={organization.logoUrl}
                    alt={organization.name}
                    className="ml-auto mb-2 max-h-12 max-w-[180px] object-contain"
                  />
                ) : null}
                <p className="text-base font-semibold text-slate-900">{organization.name}</p>
                {organization.address ? (
                  <p className="mt-1 text-xs text-slate-500">{organization.address}</p>
                ) : null}
                {organization.contactEmail ? (
                  <p className="mt-0.5 text-xs text-slate-500">{organization.contactEmail}</p>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>

        <div className="mt-6">
          <ReportingCurrencyConsolidated conversion={reportingConversion} />
        </div>

        <section className="mt-6 grid gap-4 md:grid-cols-4">
          <article className="rounded-xl border border-gray-200 p-4">
            <p className="text-xs uppercase tracking-[0.16em] text-gray-400">Revenus (hors garanties locatives)</p>
            <p className="mt-2 text-lg font-semibold">{formatCurrencySummary(revenueDataset.revenueTotals)}</p>
          </article>
          <article className="rounded-xl border border-gray-200 p-4">
            <p className="text-xs uppercase tracking-[0.16em] text-gray-400">Dépenses</p>
            <p className="mt-2 text-lg font-semibold">{formatCurrencySummary(expenseDataset.expenseTotals)}</p>
          </article>
          <article className="rounded-xl border border-gray-200 p-4">
            <p className="text-xs uppercase tracking-[0.16em] text-gray-400">Performance nette</p>
            <p className="mt-2 text-lg font-semibold">{formatCurrencySummary(statement.performanceNet)}</p>
          </article>
          <article className="rounded-xl border border-gray-200 p-4">
            <p className="text-xs uppercase tracking-[0.16em] text-gray-400">Créances de clôture</p>
            <p className="mt-2 text-lg font-semibold">{formatCurrencySummary(statement.receivable.closing)}</p>
          </article>
        </section>

        <section className="mt-6 grid gap-4 md:grid-cols-4">
          <article className="rounded-xl border border-gray-200 p-4">
            <p className="text-xs uppercase tracking-[0.16em] text-gray-400">Créances d&apos;ouverture</p>
            <p className="mt-2 text-lg font-semibold">{formatCurrencySummary(statement.receivable.opening)}</p>
          </article>
          <article className="rounded-xl border border-gray-200 p-4">
            <p className="text-xs uppercase tracking-[0.16em] text-gray-400">Garanties locatives d&apos;ouverture</p>
            <p className="mt-2 text-lg font-semibold">{formatCurrencySummary(statement.deposits.opening)}</p>
          </article>
          <article className="rounded-xl border border-gray-200 p-4">
            <p className="text-xs uppercase tracking-[0.16em] text-gray-400">Garanties locatives reçues / remboursées</p>
            <p className="mt-2 text-sm font-semibold">{formatCurrencySummary(statement.deposits.periodCredits)}</p>
            <p className="mt-1 text-sm text-gray-600">{formatCurrencySummary(statement.deposits.periodDebits)}</p>
          </article>
          <article className="rounded-xl border border-gray-200 p-4">
            <p className="text-xs uppercase tracking-[0.16em] text-gray-400">Garanties locatives de clôture</p>
            <p className="mt-2 text-lg font-semibold">{formatCurrencySummary(statement.deposits.closing)}</p>
          </article>
        </section>

        <section className="mt-8">
          <h2 className="text-lg font-semibold">Lecture mensuelle</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="border-b border-gray-200 text-left text-xs uppercase tracking-[0.14em] text-gray-400">
                <tr>
                  <th className="pb-3">Mois</th>
                  <th className="pb-3">Revenus</th>
                  <th className="pb-3">Dépenses</th>
                  <th className="pb-3">Net</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {monthlyNet.map((month) => (
                  <tr key={month.month}>
                    <td className="py-3">{month.label}</td>
                    <td className="py-3">{formatCurrencySummary(month.revenueTotals)}</td>
                    <td className="py-3">{formatCurrencySummary(month.expenseTotals)}</td>
                    <td className="py-3 font-medium">{formatCurrencySummary(month.netTotals)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-8">
          <h2 className="text-lg font-semibold">Par propriété</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="border-b border-gray-200 text-left text-xs uppercase tracking-[0.14em] text-gray-400">
                <tr>
                  <th className="pb-3">Biens</th>
                  <th className="pb-3">Revenus</th>
                  <th className="pb-3">Dépenses</th>
                  <th className="pb-3">Net</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {propertySummary.map((property) => (
                  <tr key={property.propertyId ?? "general"}>
                    <td className="py-3">{property.propertyName}</td>
                    <td className="py-3">{formatCurrencySummary(property.revenueTotals)}</td>
                    <td className="py-3">{formatCurrencySummary(property.expenseTotals)}</td>
                    <td className="py-3 font-medium">{formatCurrencySummary(property.netTotals)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-8">
          <h2 className="text-lg font-semibold">Encaissements et historique de change</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="border-b border-gray-200 text-left text-xs uppercase tracking-[0.14em] text-gray-400">
                <tr>
                  <th className="pb-3">Date</th>
                  <th className="pb-3">Bien</th>
                  <th className="pb-3">Locataire</th>
                  <th className="pb-3">Montant comptabilisé</th>
                  <th className="pb-3">Change historique</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {revenueDataset.ledger.map((payment) => (
                  <tr key={payment.paymentId}>
                    <td className="py-3">{payment.paidDate}</td>
                    <td className="py-3">{payment.propertyName}</td>
                    <td className="py-3">{payment.tenantName}</td>
                    <td className="py-3">{payment.amount.toLocaleString("fr-FR")} {payment.currencyCode}</td>
                    <td className="py-3">
                      {payment.originalAmount !== null && payment.originalCurrencyCode
                        ? `${payment.originalAmount.toLocaleString("fr-FR")} ${payment.originalCurrencyCode}`
                        : "—"}
                      {payment.appliedRate !== null ? ` · taux ${payment.appliedRate}` : ""}
                      {payment.convertedAmount !== null ? ` · converti ${payment.convertedAmount.toLocaleString("fr-FR")}` : ""}
                      {payment.rateSelectedAtIso ? ` · ${payment.rateSelectedAtIso}` : ""}
                      {payment.invoiceRemainingAmount !== null && payment.invoiceCurrencyCode
                        ? ` · reste facture ${payment.invoiceRemainingAmount.toLocaleString("fr-FR")} ${payment.invoiceCurrencyCode}`
                        : ""}
                      {payment.fxMismatch ? " · écart de change non rapproché" : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-8">
          <h2 className="text-lg font-semibold">Détail des dépenses</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="border-b border-gray-200 text-left text-xs uppercase tracking-[0.14em] text-gray-400">
                <tr>
                  <th className="pb-3">Date</th>
                  <th className="pb-3">Libellé</th>
                  <th className="pb-3">Propriété</th>
                  <th className="pb-3">Logement</th>
                  <th className="pb-3">Catégorie</th>
                  <th className="pb-3">Fournisseur</th>
                  <th className="pb-3">Payé à</th>
                  <th className="pb-3 text-right">Montant</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {expenseDataset.ledger.map((expense) => (
                  <tr key={expense.expenseId}>
                    <td className="py-3">{expense.expenseDate}</td>
                    <td className="py-3">{expense.title}</td>
                    <td className="py-3">{expense.propertyName}</td>
                    <td className="py-3">{expense.unitLabel ?? "Toute la propriété"}</td>
                    <td className="py-3">{formatExpenseCategory(expense.category)}</td>
                    <td className="py-3">{expense.vendorName ?? "-"}</td>
                    <td className="py-3">{expense.payeeName ?? "-"}</td>
                    <td className="py-3 text-right font-medium">{expense.amount.toLocaleString("fr-FR")} {expense.currencyCode}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
