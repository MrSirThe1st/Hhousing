import { redirect } from "next/navigation";
import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";
import ReportPrintTrigger from "@/components/report-print-trigger";
import { getOwnerPortalSession } from "@/lib/owner-portal/server-session";
import { loadOwnerFinancialReport } from "@/lib/owner-portal/load-owner-financial-report";
import { formatCurrencySummary, normalizeFinanceFilters, buildFinanceQueryString } from "@/lib/finance-reporting";
import { redirectIfV1FeatureDeferred } from "@/lib/v1-deferred-feature-guard";
import { createRepositoryFromEnv } from "@/app/api/shared";
import { sanitizeBrandAccentColor } from "@/lib/invoices/invoice-document";
import { FinanceExportCapError } from "@/lib/finance-export-cap";
import ReportingCurrencyConsolidated from "@/components/reporting-currency-consolidated";

type OwnerPrintPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function OwnerPrintReportPage({
  searchParams
}: OwnerPrintPageProps): Promise<React.ReactElement> {
  redirectIfV1FeatureDeferred("reports", "/owner-portal/dashboard");
  const session = await getOwnerPortalSession();
  if (session === null) {
    redirect("/login");
  }

  const params = await searchParams;
  const filters = normalizeFinanceFilters(params);
  let report;
  try {
    report = await loadOwnerFinancialReport(session, filters.from, filters.to, { includeLedger: true });
  } catch (error) {
    if (error instanceof FinanceExportCapError) {
      return <div className="p-8 text-sm text-rose-700">{error.message}</div>;
    }
    throw error;
  }
  if (session.accesses.length > 0 && report.scopes.length === 0) {
    return (
      <div className="p-8 text-sm text-rose-700">
        Les rapports propriétaire ne sont pas inclus dans l&apos;offre de cette organisation.
      </div>
    );
  }

  const query = buildFinanceQueryString({ ...filters, propertyId: null, ownerId: null });
  const firstScope = report.scopes[0];
  const repositoryResult = createRepositoryFromEnv();
  const organization =
    firstScope && repositoryResult.success
      ? await repositoryResult.data.getOrganizationById(firstScope.organizationId)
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
        <ReportPrintTrigger backHref={`/owner-portal/dashboard/reports?${query}`} />
        <p className="text-xs font-semibold uppercase tracking-[0.22em]" style={{ color: accent }}>
          {brandName ?? "Haraka Property"} · Relevé propriétaire
        </p>
        <h1 className="mt-2 text-3xl font-semibold">Relevé financier</h1>
        <p className="mt-2 text-sm text-gray-600">Période du {filters.from} au {filters.to}</p>
        <p className="mt-1 text-sm text-gray-500">
          Devise de reporting : {report.reportingCurrency}. Totaux consolidés convertis aux taux historiques.
        </p>
        {organization ? (
          <div className="mt-3">
            {organization.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={organization.logoUrl}
                alt={organization.name}
                className="mb-2 max-h-12 max-w-[180px] object-contain"
              />
            ) : null}
            <p className="text-base font-semibold">{organization.name}</p>
          </div>
        ) : null}

        <div className="mt-6">
          <ReportingCurrencyConsolidated conversion={report.reportingConversion} />
        </div>

        <section className="mt-6 grid gap-4 md:grid-cols-4">
          <article className="rounded-xl border p-4">
            <p className="text-xs uppercase text-gray-400">Encaissé</p>
            <p className="mt-2 font-semibold">{formatCurrencySummary(report.statement.collected)}</p>
          </article>
          <article className="rounded-xl border p-4">
            <p className="text-xs uppercase text-gray-400">Dépenses</p>
            <p className="mt-2 font-semibold">{formatCurrencySummary(report.statement.expenses)}</p>
          </article>
          <article className="rounded-xl border p-4">
            <p className="text-xs uppercase text-gray-400">Performance nette</p>
            <p className="mt-2 font-semibold">{formatCurrencySummary(report.statement.performanceNet)}</p>
          </article>
          <article className="rounded-xl border p-4">
            <p className="text-xs uppercase text-gray-400">Créances de clôture</p>
            <p className="mt-2 font-semibold">{formatCurrencySummary(report.statement.receivable.closing)}</p>
          </article>
        </section>

        <section className="mt-6 grid gap-4 md:grid-cols-4">
          <article className="rounded-xl border p-4">
            <p className="text-xs uppercase text-gray-400">Créances d&apos;ouverture</p>
            <p className="mt-2 font-semibold">{formatCurrencySummary(report.statement.receivable.opening)}</p>
          </article>
          <article className="rounded-xl border p-4">
            <p className="text-xs uppercase text-gray-400">Garanties locatives d&apos;ouverture</p>
            <p className="mt-2 font-semibold">{formatCurrencySummary(report.statement.deposits.opening)}</p>
          </article>
          <article className="rounded-xl border p-4">
            <p className="text-xs uppercase text-gray-400">Garanties locatives reçues / remboursées</p>
            <p className="mt-2 text-sm font-semibold">{formatCurrencySummary(report.statement.deposits.periodCredits)}</p>
            <p className="mt-1 text-sm">{formatCurrencySummary(report.statement.deposits.periodDebits)}</p>
          </article>
          <article className="rounded-xl border p-4">
            <p className="text-xs uppercase text-gray-400">Garanties locatives de clôture</p>
            <p className="mt-2 font-semibold">{formatCurrencySummary(report.statement.deposits.closing)}</p>
          </article>
        </section>

        <section className="mt-8">
          <h2 className="text-lg font-semibold">Encaissements</h2>
          <table className="mt-4 min-w-full text-sm">
            <tbody>
              {report.revenueLedger.map((row) => (
                <tr key={row.paymentId} className="border-b">
                  <td className="py-2">{row.paidDate}</td>
                  <td className="py-2">{row.propertyName}</td>
                  <td className="py-2">{row.amount.toLocaleString("fr-FR")} {row.currencyCode}</td>
                  <td className="py-2">
                    {row.originalAmount !== null && row.originalCurrencyCode
                      ? `${row.originalAmount} ${row.originalCurrencyCode} · taux ${row.appliedRate ?? "—"}`
                      : "—"}
                    {row.convertedAmount !== null ? ` · converti ${row.convertedAmount}` : ""}
                    {row.rateSelectedAtIso ? ` · ${row.rateSelectedAtIso}` : ""}
                    {row.invoiceRemainingAmount !== null && row.invoiceCurrencyCode
                      ? ` · reste ${row.invoiceRemainingAmount} ${row.invoiceCurrencyCode}`
                      : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="mt-8">
          <h2 className="text-lg font-semibold">Dépenses</h2>
          <table className="mt-4 min-w-full text-sm">
            <tbody>
              {report.expenseLedger.map((row) => (
                <tr key={row.expenseId} className="border-b">
                  <td className="py-2">{row.expenseDate}</td>
                  <td className="py-2">{row.title}</td>
                  <td className="py-2">{row.propertyName}</td>
                  <td className="py-2">{row.amount.toLocaleString("fr-FR")} {row.currencyCode}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
