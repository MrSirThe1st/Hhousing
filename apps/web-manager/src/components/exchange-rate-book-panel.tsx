"use client";

import { requestFailed } from "@/components/request-feedback";
import { PendingButton } from "@/components/universal-loading-state";
import UiIcon from "@/components/ui-icon";
import DateInput from "./date-input";
import { useCallback, useEffect, useState } from "react";
import type { ExchangeRateQuotation } from "@hhousing/domain";
import { getWithAuth, postWithAuth } from "../lib/api-client";

type ExchangeRateBookPanelProps = {
  canEdit: boolean;
};

export default function ExchangeRateBookPanel({
  canEdit
}: ExchangeRateBookPanelProps): React.ReactElement {
  const [rates, setRates] = useState<ExchangeRateQuotation[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [baseCurrency, setBaseCurrency] = useState("USD");
  const [quoteCurrency, setQuoteCurrency] = useState("CDF");
  const [rate, setRate] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(
    () => new Date().toISOString().substring(0, 10)
  );

  const loadRates = useCallback(async () => {
    const result = await getWithAuth<{ rates: ExchangeRateQuotation[] }>(
      "/api/exchange-rates"
    );
    if (result.success) {
      setRates(result.data.rates);
    }
  }, []);

  useEffect(() => {
    void loadRates();
  }, [loadRates]);

  async function handleAppend(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    if (!canEdit) return;
    setBusy(true);
    setError(null);
    setMessage(null);

    const result = await postWithAuth<ExchangeRateQuotation>("/api/exchange-rates", {
      baseCurrency,
      quoteCurrency,
      rate,
      effectiveDate
    }).catch(requestFailed);

    if (!result.success) {
      setError(result.error);
      setBusy(false);
      return;
    }

    setRate("");
    setMessage("Taux ajouté (append-only).");
    setBusy(false);
    await loadRates();
  }

  return (
    <section className="hh-card">
      <h2 className="text-base font-semibold text-[#010a19]">Livre de taux de change</h2>
      <p className="mt-1 text-sm text-slate-500">
        Append-only : 1 unité de devise de base = taux × devise cotée (ex. 1 USD = 2800 CDF).
      </p>

      {canEdit ? (
        <form onSubmit={handleAppend} className="mt-4 grid gap-3 sm:grid-cols-5">
          <label className="text-xs font-medium text-slate-600">
            Base
            <input
              value={baseCurrency}
              onChange={(e) => setBaseCurrency(e.target.value.toUpperCase())}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              maxLength={8}
              required
            />
          </label>
          <label className="text-xs font-medium text-slate-600">
            Cotée
            <input
              value={quoteCurrency}
              onChange={(e) => setQuoteCurrency(e.target.value.toUpperCase())}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              maxLength={8}
              required
            />
          </label>
          <label className="text-xs font-medium text-slate-600">
            Taux
            <input
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              placeholder="2800"
              required
            />
          </label>
          <label className="text-xs font-medium text-slate-600">
            Date d&apos;effet
            <DateInput
              aria-label="Date d’effet" value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              required
            />
          </label>
          <div className="flex items-end">
            <PendingButton pending={busy}
              type="submit"
              className="hh-btn hh-btn-primary w-full"
            >
              <UiIcon name="plus" /> Ajouter
            </PendingButton>
          </div>
        </form>
      ) : null}

      {message ? <p className="mt-3 text-sm text-emerald-700">{message}</p> : null}
      {error ? <p role="alert" className="mt-3 text-sm text-red-600">{error}</p> : null}

      <div className="mt-4 overflow-x-auto">
        {rates.length === 0 ? (
          <p className="text-sm text-slate-500">Aucun taux enregistré.</p>
        ) : (
          <table className="hh-table">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <th className="py-2 pr-3">Paire</th>
                <th className="hh-number py-2 pr-3">Taux</th>
                <th className="py-2 pr-3">Effet</th>
                <th className="py-2">Créé</th>
              </tr>
            </thead>
            <tbody>
              {rates.map((row) => (
                <tr key={row.id} className="border-b border-slate-100">
                  <td className="py-2 pr-3 font-medium text-[#010a19]">
                    {row.baseCurrency}/{row.quoteCurrency}
                  </td>
                  <td className="hh-number py-2 pr-3">{row.rate}</td>
                  <td className="py-2 pr-3">{row.effectiveDate}</td>
                  <td className="py-2 text-slate-500">
                    {new Date(row.createdAtIso).toLocaleString("fr-FR")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
