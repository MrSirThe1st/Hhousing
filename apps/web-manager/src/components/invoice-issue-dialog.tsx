"use client";

import { useEffect, useRef, useState } from "react";
import type { IssueInvoiceOutput } from "@hhousing/api-contracts";
import { getWithAuth, postWithAuth } from "../lib/api-client";
import { frenchDate } from "../lib/display-date";
import { formatInvoiceMoney } from "../lib/invoices/invoice-summary";
import { FinancialDocumentDialog } from "./financial-document-dialog";
import { requestFailed } from "./request-feedback";
import { SearchableSelect } from "./searchable-select";
import type { SelectionOption } from "./selection-options";
import UniversalLoadingState, { PendingButton } from "./universal-loading-state";

type Preview = { totalAmount: number; currencyCode: string; dueDate: string };

export function InvoiceIssueDialog({ organizationId, options, onClose, onIssued }: {
  organizationId: string; options: SelectionOption[]; onClose: () => void;
  onIssued: (result: IssueInvoiceOutput, period: string) => void;
}) {
  const [leaseId, setLeaseId] = useState("");
  const [period, setPeriod] = useState(() => new Date().toISOString().slice(0, 7));
  const [preview, setPreview] = useState<{ key: string; data?: Preview; error?: string }>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const key = leaseId && /^\d{4}-(0[1-9]|1[0-2])$/.test(period) ? `${leaseId}:${period}` : "";
  const current = preview?.key === key ? preview : undefined;

  useEffect(() => {
    if (!key) return;
    let active = true;
    const query = new URLSearchParams({ leaseId, period });
    void getWithAuth<Preview>(`/api/invoices/preview?${query}`).catch(requestFailed).then(result => {
      if (active) setPreview(result.success ? { key, data: result.data } : { key, error: result.error });
    });
    return () => { active = false; };
  }, [key, leaseId, period]);

  async function issue() {
    if (!current?.data || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError(undefined);
    const result = await postWithAuth<IssueInvoiceOutput>("/api/invoices", {
      organizationId, leaseId, period
    }).catch(requestFailed);
    if (result.success) onIssued(result.data, period);
    else setError(result.error);
    submitting.current = false;
    setBusy(false);
  }

  return <FinancialDocumentDialog title="Émettre une facture" onClose={onClose} busy={busy}>
    <form className="space-y-4" onSubmit={event => { event.preventDefault(); void issue(); }}>
      <div>
        <label htmlFor="issue-lease" className="mb-1 block text-sm font-medium">Contrat de bail</label>
        <SearchableSelect id="issue-lease" label="Contrat de bail" value={leaseId} options={options}
          placeholder="Choisir un contrat de bail…" disabled={busy}
          onChange={value => {
            if (value === leaseId) return;
            setPreview(undefined);
            setError(undefined);
            setLeaseId(value);
          }} />
      </div>
      <div>
        <label htmlFor="issue-period" className="mb-1 block text-sm font-medium">Période de facturation</label>
        <input id="issue-period" type="month" className="w-full" value={period} disabled={busy} required
          onChange={event => { setPreview(undefined); setError(undefined); setPeriod(event.target.value); }} />
      </div>
      {key && !current && <UniversalLoadingState size="compact" minHeightClassName="min-h-20" />}
      {current?.data && <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
        <p className="text-sm text-slate-500 dark:text-slate-400">Montant de la facture</p>
        <p className="text-xl font-semibold tabular-nums">{formatInvoiceMoney(current.data.totalAmount, current.data.currencyCode)}</p>
        <p className="text-sm text-slate-500 dark:text-slate-400">Échéance le {frenchDate(current.data.dueDate)}</p>
      </div>}
      {(error || current?.error) && <p role="alert" className="hh-error text-sm">{error || current?.error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="hh-btn hh-btn-outline" onClick={onClose} disabled={busy}>Annuler</button>
        <PendingButton type="submit" className="hh-btn hh-btn-primary" pending={busy} disabled={!current?.data}>
          Confirmer l’émission
        </PendingButton>
      </div>
    </form>
  </FinancialDocumentDialog>;
}
