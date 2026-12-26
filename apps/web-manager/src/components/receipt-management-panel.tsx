"use client";

import { useMemo, useState } from "react";
import EmptyState from "@/components/empty-state";
import StatusBadge from "@/components/status-badge";
import ActionMenu from "@/components/action-menu";
import { SearchableSelect } from "@/components/searchable-select";
import { StandardSelect } from "@/components/standard-select";
import CreateSuccessBanner from "./create-success-banner";
import ResponsiveTable from "./responsive-table";
import { FinancialDocumentDialog } from "./financial-document-dialog";
import { ALL_DOCUMENT_PERIODS, FinancialDocumentFilters, DocumentFilterPopover, documentDateMatches, type DocumentPeriod } from "./financial-document-filters";
import { normalizeSelectionSearch } from "./selection-options";
import { postWithAuth } from "../lib/api-client";
import { requestFailed } from "@/components/request-feedback";
import { formatReceiptMoney } from "../lib/receipts/receipt-labels";
import type { PaymentReceiptRecord, QuittanceRecord, ReceiptRecord } from "../lib/receipts/receipt-model";
import { frenchDate } from "../lib/display-date";

type ReceiptTab = "payment" | "quittance";
type ReceiptFilters = { validity: string; lease: string };
const CLEAR_FILTERS: ReceiptFilters = { validity: "", lease: "" };

function receiptDate(receipt: ReceiptRecord): string | null {
  return receipt.kind === "payment" ? receipt.paidDate : receipt.paidAt;
}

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
  const [period, setPeriod] = useState<DocumentPeriod>(ALL_DOCUMENT_PERIODS);
  const [filters, setFilters] = useState(CLEAR_FILTERS);
  const [draftFilters, setDraftFilters] = useState(CLEAR_FILTERS);
  const [selected, setSelected] = useState<ReceiptRecord | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const source = tab === "payment" ? paymentReceipts : quittances;
  const leaseOptions = useMemo(() => {
    const seen = new Map<string, { value: string; label: string; description: string }>();
    for (const receipt of [...paymentReceipts, ...quittances]) {
      seen.set(receipt.leaseId, { value: receipt.leaseId, label: receipt.tenantName,
        description: [receipt.propertyName, receipt.unitLabel].filter(Boolean).join(" · ") });
    }
    return [...seen.values()];
  }, [paymentReceipts, quittances]);

  const filtered = useMemo(() => {
    const query = normalizeSelectionSearch(searchTerm);
    return source.filter(receipt =>
      (!filters.validity || receipt.validity === filters.validity)
      && (!filters.lease || receipt.leaseId === filters.lease)
      && documentDateMatches(receiptDate(receipt), period)
      && normalizeSelectionSearch([receipt.reference, receipt.tenantName, receipt.propertyName,
        receipt.unitLabel, receipt.invoiceNumber, receipt.kind === "payment" ? receipt.invoicePeriod : receipt.period
      ].join(" ")).includes(query)
    );
  }, [filters, period, searchTerm, source]);

  function receiptPath(receipt: ReceiptRecord): string {
    return receipt.kind === "payment"
      ? `/api/receipts/payment/${encodeURIComponent(receipt.paymentId)}`
      : `/api/receipts/quittance/${encodeURIComponent(receipt.invoiceId)}`;
  }

  function printReceipt(receipt: ReceiptRecord): void {
    const popup = window.open(`${receiptPath(receipt)}/preview`, "_blank", "width=980,height=760");
    if (!popup) {
      setError("Impossible d'ouvrir la fenêtre d'impression. Vérifiez le bloqueur de pop-up.");
      return;
    }
    popup.opener = null;
    popup.onload = () => {
      popup.focus();
      popup.print();
    };
  }

  function downloadPdf(receipt: ReceiptRecord): void {
    window.location.href = `${receiptPath(receipt)}/pdf`;
  }

  async function resendReceipt(receipt: ReceiptRecord): Promise<void> {
    if (!writable || busyId) return;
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

  const title = (receipt: ReceiptRecord) => <div className="min-w-0">
    <button type="button" onClick={() => setSelected(receipt)}
      className="block max-w-full truncate font-semibold text-[var(--brand-primary,var(--color-primary))] hover:underline" title={receipt.reference}>{receipt.reference}</button>
    <p className="text-sm text-slate-500 dark:text-slate-400">{receipt.tenantName}</p>
  </div>;
  const property = (receipt: ReceiptRecord) => [receipt.propertyName, receipt.unitLabel].filter(Boolean).join(" · ") || "—";
  const date = (receipt: ReceiptRecord) => frenchDate(receiptDate(receipt)?.slice(0, 10) ?? "") || "—";
  const amount = (receipt: ReceiptRecord) => formatReceiptMoney(receipt.amount, receipt.currencyCode);
  const validity = (receipt: ReceiptRecord) => <StatusBadge tone={receipt.validity === "valid" ? "positive" : "neutral"}>
    {receipt.validity === "valid" ? "Valide" : receipt.kind === "payment" ? "Annulé" : "Annulée"}
  </StatusBadge>;
  const menu = (receipt: ReceiptRecord, inPreview = false) => <ActionMenu floating pending={busyId === receipt.id}
    items={[
      ...(inPreview ? [] : [{ icon: "eye" as const, label: "Aperçu", onSelect: () => setSelected(receipt) }]),
      { icon: "download", label: "Télécharger le PDF", onSelect: () => downloadPdf(receipt) },
      { label: "Imprimer", onSelect: () => printReceipt(receipt) },
      { label: "Renvoyer", disabled: !writable || receipt.validity !== "valid" || Boolean(busyId),
        onSelect: () => { void resendReceipt(receipt); } }
    ]} />;

  return (
    <div className="workspace-page space-y-5">
      <div className="workspace-heading">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Reçus</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Reçus de paiement et quittances de loyer.</p>
        </div>
      </div>
      {message && <CreateSuccessBanner message={message} />}
      {error && <p role="alert" className="hh-error">{error}</p>}

      <div className="hh-tabs" role="group" aria-label="Type de justificatif">
        <button type="button" aria-pressed={tab === "payment"} onClick={() => setTab("payment")}>
          Reçus de paiement ({paymentReceipts.length})
        </button>
        <button type="button" aria-pressed={tab === "quittance"} onClick={() => setTab("quittance")}>
          Quittances de loyer ({quittances.length})
        </button>
      </div>

      <FinancialDocumentFilters search={searchTerm} onSearch={setSearchTerm}
        placeholder="Référence, locataire ou bien" period={period} onPeriod={setPeriod}
        periodLabel="Période de paiement"
        secondary={<DocumentFilterPopover count={Object.values(filters).filter(Boolean).length}
          onOpen={() => setDraftFilters(filters)} onApply={() => setFilters(draftFilters)}
          onReset={() => setFilters(CLEAR_FILTERS)}>
          <div>
            <label htmlFor="receipt-lease" className="mb-1 block text-sm">Locataire</label>
            <SearchableSelect id="receipt-lease" label="Locataire" value={draftFilters.lease}
              onChange={lease => setDraftFilters(current => ({ ...current, lease }))}
              options={[{ value: "", label: "Tous les locataires" }, ...leaseOptions]}
              placeholder="Tous les locataires" />
          </div>
          <label className="block text-sm">
            <span className="mb-1 block">Validité</span>
            <StandardSelect className="w-full" value={draftFilters.validity}
              onChange={event => setDraftFilters(current => ({ ...current, validity: event.target.value }))}>
              <option value="">Tous les statuts</option>
              <option value="valid">Valides</option>
              <option value="cancelled">Annulés</option>
            </StandardSelect>
          </label>
        </DocumentFilterPopover>}
      />

      <ResponsiveTable framed data={filtered} keyExtractor={receipt => receipt.id}
        emptyState={<EmptyState kind={source.length ? "filtered" : "empty"}
          title={source.length ? "Aucun résultat" : tab === "payment" ? "Aucun reçu de paiement" : "Aucune quittance"} />}
        columns={[
          { header: "Justificatif", render: title },
          { header: "Bien / logement", render: property },
          { header: "Date", render: date },
          { header: "Montant", className: "text-right", render: receipt => <span className="font-semibold">{amount(receipt)}</span> },
          { header: "Statut", render: validity },
          { header: "Actions", className: "text-right", render: receipt => menu(receipt) }
        ]}
        renderMobileCard={receipt => <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">{title(receipt)}{menu(receipt)}</div>
          <p className="text-sm text-slate-500 dark:text-slate-400">{property(receipt)} · {date(receipt)}</p>
          <div className="flex flex-wrap justify-between gap-2"><span className="font-semibold tabular-nums">{amount(receipt)}</span>{validity(receipt)}</div>
        </div>}
      />

      {selected && <FinancialDocumentDialog wide
        title={selected.kind === "payment" ? "Reçu de paiement" : "Quittance de loyer"}
        onClose={() => setSelected(null)}>
        <p className="mb-2 break-words text-sm text-slate-500 dark:text-slate-400">{selected.reference}</p>
        <div className="mb-3 flex justify-end">{menu(selected, true)}</div>
        <iframe title={`Aperçu ${selected.reference}`} src={`${receiptPath(selected)}/preview`}
          className="h-[60dvh] w-full rounded-lg border border-slate-200 dark:border-slate-700" />
      </FinancialDocumentDialog>}
    </div>
  );
}
