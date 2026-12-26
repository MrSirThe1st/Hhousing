"use client";

import { useMemo, useState } from "react";
import EmptyState from "@/components/empty-state";
import StatusBadge from "@/components/status-badge";
import ActionMenu from "@/components/action-menu";
import { SearchableSelect } from "@/components/searchable-select";
import { StandardSelect } from "@/components/standard-select";
import { PendingButton } from "@/components/universal-loading-state";
import { postWithAuth } from "../lib/api-client";
import { requestFailed } from "@/components/request-feedback";
import {
  FILTER_BAR_CLASS,
  FILTER_FIELD_ACTION_CLASS,
  FILTER_FIELD_CLASS,
  FILTER_FIELD_GROW_CLASS,
  FILTER_INPUT_CLASS,
  FILTER_LABEL_CLASS,
  FILTER_RESET_BUTTON_CLASS,
  FILTER_SELECT_CLASS
} from "../lib/filter-field-classes";
import { formatReceiptMoney } from "../lib/receipts/receipt-labels";
import type { PaymentReceiptRecord, QuittanceRecord, ReceiptRecord } from "../lib/receipts/receipt-model";
import { frenchDate } from "../lib/display-date";

type ReceiptTab = "payment" | "quittance";

export default function ReceiptManagementPanel({
  paymentReceipts,
  quittances,
  writable
}: {
  paymentReceipts: PaymentReceiptRecord[];
  quittances: QuittanceRecord[];
  writable: boolean;
}): React.ReactElement {
  const [tab, setTab] = useState<ReceiptTab>("payment");
  const [searchTerm, setSearchTerm] = useState("");
  const [validityFilter, setValidityFilter] = useState<"all" | "valid" | "cancelled">("all");
  const [leaseFilter, setLeaseFilter] = useState("all");
  const [selected, setSelected] = useState<ReceiptRecord | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const source = tab === "payment" ? paymentReceipts : quittances;
  const leaseOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const receipt of [...paymentReceipts, ...quittances]) {
      seen.set(receipt.leaseId, receipt.tenantName);
    }
    return [...seen.entries()];
  }, [paymentReceipts, quittances]);

  const filtered = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLocaleLowerCase("fr");
    return source.filter((receipt) => {
      if (validityFilter !== "all" && receipt.validity !== validityFilter) {
        return false;
      }
      if (leaseFilter !== "all" && receipt.leaseId !== leaseFilter) {
        return false;
      }
      if (!normalizedSearch) {
        return true;
      }
      const haystack = [
        receipt.reference,
        receipt.tenantName,
        receipt.propertyName,
        receipt.unitLabel,
        receipt.kind === "payment" ? receipt.invoiceNumber : receipt.invoiceNumber,
        receipt.kind === "payment" ? receipt.invoicePeriod : receipt.period
      ]
        .filter((value): value is string => Boolean(value))
        .join(" ")
        .toLocaleLowerCase("fr");
      return haystack.includes(normalizedSearch);
    });
  }, [leaseFilter, searchTerm, source, validityFilter]);

  function receiptPath(receipt: ReceiptRecord): string {
    return receipt.kind === "payment"
      ? `/api/receipts/payment/${encodeURIComponent(receipt.paymentId)}`
      : `/api/receipts/quittance/${encodeURIComponent(receipt.invoiceId)}`;
  }

  function previewReceipt(receipt: ReceiptRecord): void {
    window.open(`${receiptPath(receipt)}/preview`, "_blank", "noopener,noreferrer");
  }

  function printReceipt(receipt: ReceiptRecord): void {
    const popup = window.open(`${receiptPath(receipt)}/preview`, "_blank", "noopener,noreferrer,width=980,height=760");
    if (!popup) {
      setError("Impossible d'ouvrir la fenêtre d'impression. Vérifiez le bloqueur de pop-up.");
      return;
    }
    popup.onload = () => {
      popup.focus();
      popup.print();
    };
  }

  function downloadPdf(receipt: ReceiptRecord): void {
    window.location.href = `${receiptPath(receipt)}/pdf`;
  }

  async function resendReceipt(receipt: ReceiptRecord): Promise<void> {
    if (receipt.validity !== "valid") {
      setError("Ce document n'est plus valable et ne peut pas être renvoyé.");
      return;
    }
    setBusyId(receipt.id);
    setError(null);
    setMessage(null);
    const result = await postWithAuth<{ receipt: ReceiptRecord }>(`${receiptPath(receipt)}/resend`, {}).catch(requestFailed);
    setBusyId(null);
    if (!result.success) {
      setError(result.error);
      return;
    }
    setMessage(`Renvoi demandé pour ${receipt.reference}. Les canaux déjà réussis ne sont pas dupliqués.`);
  }

  return (
    <div className="workspace-page space-y-6">
      <div className="workspace-heading">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#010a19]">Reçus</h1>
          <p className="text-sm text-slate-500">
            Reçus de paiement générés à partir des encaissements confirmés, et quittances lorsque la période est entièrement réglée.
          </p>
        </div>
      </div>

      <div className="hh-tabs">
        <button type="button" aria-pressed={tab === "payment"} onClick={() => setTab("payment")}>
          Reçus de paiement ({paymentReceipts.length})
        </button>
        <button type="button" aria-pressed={tab === "quittance"} onClick={() => setTab("quittance")}>
          Quittances de loyer ({quittances.length})
        </button>
      </div>

      <div className={FILTER_BAR_CLASS}>
        <div className={FILTER_FIELD_GROW_CLASS}>
          <label className={FILTER_LABEL_CLASS}>Rechercher</label>
          <input
            type="search"
            aria-label="Rechercher · Référence, locataire, bien ou période"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Référence, locataire, bien ou période"
            className={FILTER_INPUT_CLASS}
          />
        </div>
        <div className={FILTER_FIELD_CLASS}>
          <label className={FILTER_LABEL_CLASS}>Locataire</label>
          <SearchableSelect
            label="Locataire"
            value={leaseFilter}
            onChange={(choice) => setLeaseFilter(choice)}
            options={[
              { value: "all", label: "Tous les locataires" },
              ...leaseOptions.map(([leaseId, tenantName]) => ({ value: leaseId, label: tenantName }))
            ]}
          />
        </div>
        <div className={FILTER_FIELD_CLASS}>
          <label className={FILTER_LABEL_CLASS}>Validité</label>
          <StandardSelect
            value={validityFilter}
            onChange={(event) => setValidityFilter(event.target.value as "all" | "valid" | "cancelled")}
            className={FILTER_SELECT_CLASS}
          >
            <option value="all">Tous</option>
            <option value="valid">Valides</option>
            <option value="cancelled">Annulés</option>
          </StandardSelect>
        </div>
        <div className={FILTER_FIELD_ACTION_CLASS}>
          <label className={`${FILTER_LABEL_CLASS} invisible`} aria-hidden>
            Actions
          </label>
          <button
            type="button"
            onClick={() => {
              setSearchTerm("");
              setValidityFilter("all");
              setLeaseFilter("all");
            }}
            className={`w-full ${FILTER_RESET_BUTTON_CLASS}`}
          >
            Réinitialiser
          </button>
        </div>
      </div>

      {message ? (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{message}</div>
      ) : null}
      {error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      ) : null}

      {filtered.length === 0 ? (
        <EmptyState
          kind={source.length ? "filtered" : "empty"}
          title={source.length ? "Aucun résultat" : tab === "payment" ? "Aucun reçu de paiement" : "Aucune quittance"}
        />
      ) : (
        <div className="hh-table-frame overflow-hidden">
          <div className="overflow-x-auto">
            <table className="hh-table">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                <tr>
                  <th className="px-5 py-3 text-left">Référence</th>
                  <th className="px-5 py-3 text-left">Locataire</th>
                  <th className="px-5 py-3 text-left">Bien / logement</th>
                  <th className="px-5 py-3 text-left">Date</th>
                  <th className="hh-number px-5 py-3 text-right">Montant</th>
                  <th className="px-5 py-3 text-left">Statut</th>
                  <th className="hh-row-actions px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((receipt) => (
                  <tr
                    key={receipt.id}
                    className="cursor-pointer transition-colors hover:bg-slate-50/80"
                    tabIndex={0}
                    onClick={() => setSelected(receipt)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setSelected(receipt);
                      }
                    }}
                  >
                    <td className="px-5 py-4 font-medium text-[#010a19]">{receipt.reference}</td>
                    <td className="px-5 py-4 text-slate-600">{receipt.tenantName}</td>
                    <td className="px-5 py-4 text-slate-600">{receipt.propertyName} · {receipt.unitLabel}</td>
                    <td className="px-5 py-4 text-slate-600">
                      {frenchDate(receipt.kind === "payment" ? receipt.paidDate : receipt.paidAt ?? "")}
                    </td>
                    <td className="hh-number px-5 py-4 text-right font-medium text-[#010a19]">
                      {formatReceiptMoney(receipt.amount, receipt.currencyCode)}
                    </td>
                    <td className="px-5 py-4">
                      <StatusBadge tone={receipt.validity === "valid" ? "positive" : "neutral"}>
                        {receipt.validity === "valid" ? "Valide" : "Annulé"}
                      </StatusBadge>
                    </td>
                    <td className="hh-row-actions px-5 py-4 text-right">
                      <div className="flex items-center justify-end" onClick={(event) => event.stopPropagation()}>
                        <ActionMenu
                          pending={busyId === receipt.id}
                          items={[
                            { icon: "eye", label: "Aperçu", onSelect: () => previewReceipt(receipt) },
                            { icon: "download", label: "Télécharger le PDF", onSelect: () => downloadPdf(receipt) },
                            { label: "Imprimer", onSelect: () => printReceipt(receipt) },
                            {
                              label: "Renvoyer",
                              disabled: !writable || receipt.validity !== "valid" || busyId === receipt.id,
                              onSelect: () => {
                                void resendReceipt(receipt);
                              }
                            }
                          ]}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selected ? (
        <div className="fixed inset-0 z-60 bg-[#010a19]/45 p-4 md:p-8">
          <div className="ml-auto h-full w-full max-w-3xl overflow-y-auto rounded-xl border border-gray-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-[#010a19]">
                  {selected.kind === "payment" ? "Reçu de paiement" : "Quittance de loyer"}
                </h2>
                <p className="text-sm text-gray-500">{selected.reference}</p>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="hh-btn hh-btn-outline hh-btn-sm">
                Fermer
              </button>
            </div>
            <iframe
              title={`Aperçu ${selected.reference}`}
              src={`${receiptPath(selected)}/preview`}
              className="h-[520px] w-full rounded-lg border border-slate-200"
            />
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button type="button" className="hh-btn hh-btn-outline" onClick={() => printReceipt(selected)}>
                Imprimer
              </button>
              <button type="button" className="hh-btn hh-btn-outline" onClick={() => downloadPdf(selected)}>
                Télécharger le PDF
              </button>
              <PendingButton
                pending={busyId === selected.id}
                type="button"
                className="hh-btn hh-btn-primary"
                disabled={!writable || selected.validity !== "valid" || busyId === selected.id}
                onClick={() => {
                  void resendReceipt(selected);
                }}
              >
                Renvoyer
              </PendingButton>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
