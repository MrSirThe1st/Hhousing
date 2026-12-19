import type { ReportingCurrencyConversion } from "@hhousing/domain";

function formatAmount(amount: number, currencyCode: string): string {
  return `${amount.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencyCode}`;
}

export function formatReportingConversionAmount(
  amount: number | null,
  currencyCode: string
): string {
  if (amount === null) {
    return "indisponible";
  }
  return formatAmount(amount, currencyCode);
}

export default function ReportingCurrencyConsolidated({
  conversion
}: {
  conversion: ReportingCurrencyConversion;
}): React.ReactElement {
  if (!conversion.available) {
    return (
      <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <p className="font-semibold">Consolidation {conversion.reportingCurrency} indisponible</p>
        <p className="mt-1">
          Un taux historique manque pour convertir toutes les devises. Les totaux restent groupés par devise.
          Aucun total mixte non converti n&apos;est affiché.
        </p>
      </section>
    );
  }

  const rows = [
    ["Encaissé consolidé", conversion.collected],
    ["Dépenses consolidées", conversion.expenses],
    ["Performance nette consolidée", conversion.performanceNet],
    ["Créances d'ouverture consolidées", conversion.receivableOpening],
    ["Créances de clôture consolidées", conversion.receivableClosing],
    ["Cautions d'ouverture consolidées", conversion.depositsOpening],
    ["Cautions de clôture consolidées", conversion.depositsClosing]
  ] as const;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-xs uppercase tracking-wide text-slate-500">
        Totaux consolidés en {conversion.reportingCurrency}
      </p>
      <p className="mt-1 text-xs text-slate-500">
        Conversion historique : soldes d&apos;ouverture au {conversion.openingAsOfDate}, activité aux dates
        comptabilisées, soldes de clôture au {conversion.closingAsOfDate}.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {rows.map(([label, amount]) => (
          <div key={label}>
            <p className="text-xs text-slate-500">{label}</p>
            <p className="mt-1 text-sm font-semibold tabular-nums text-[#010a19]">
              {formatReportingConversionAmount(amount, conversion.reportingCurrency)}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
