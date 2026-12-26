"use client";

import { SearchableSelect } from "@/components/searchable-select";
import { StandardSelect } from "@/components/standard-select";

import { requestFailed } from "@/components/request-feedback";
import { PendingButton } from "@/components/universal-loading-state";
import EmptyState from "@/components/empty-state";
import StatusBadge from "@/components/status-badge";
import UiIcon from "@/components/ui-icon";
import DateInput from "./date-input";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { GetInvoiceDetailOutput, LeaseWithTenantView } from "@hhousing/api-contracts";
import type { Invoice, LeaseCreditBalance, Organization } from "@hhousing/domain";
import { getWithAuth, patchWithAuth, postWithAuth } from "../lib/api-client";
import TableSkeleton from "./table-skeleton";
import ActionMenu from "./action-menu";
import { buildInvoiceDocumentContext, buildInvoiceDocumentHtml } from "../lib/invoices/invoice-document";
import { formatInvoiceMoney, summarizeInvoicesByCurrency } from "../lib/invoices/invoice-summary";
import {
  FILTER_BAR_CLASS,
  FILTER_DATE_CLASS,
  FILTER_FIELD_ACTION_CLASS,
  FILTER_FIELD_CLASS,
  FILTER_FIELD_DATE_CLASS,
  FILTER_FIELD_GROW_CLASS,
  FILTER_INPUT_CLASS,
  FILTER_LABEL_CLASS,
  FILTER_RESET_BUTTON_CLASS,
  FILTER_SELECT_CLASS
} from "../lib/filter-field-classes";
import posthog from "posthog-js";

type InvoiceManagementPanelProps = {
  invoices: Invoice[];
  leases: LeaseWithTenantView[];
  credits: LeaseCreditBalance[];
  organization: Organization | null;
  brandPrimaryColor?: string | null;
};


const STATUS_LABELS: Record<Invoice["status"], string> = {
  issued: "Émise",
  partial: "Partielle",
  paid: "Payée",
  void: "Annulée"
};


const EMAIL_LABELS: Record<Invoice["emailStatus"], string> = {
  not_sent: "Non envoyé",
  queued: "En attente",
  sent: "Envoyé",
  failed: "Échec"
};

export default function InvoiceManagementPanel({
  invoices,
  leases,
  credits,
  organization,
  brandPrimaryColor = null
}: InvoiceManagementPanelProps): React.ReactElement {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<Invoice["status"] | "all">("all");
  const [emailStatusFilter, setEmailStatusFilter] = useState<Invoice["emailStatus"] | "all">("all");
  const [leaseFilter, setLeaseFilter] = useState<string>("all");
  const [dueDateFrom, setDueDateFrom] = useState("");
  const [dueDateTo, setDueDateTo] = useState("");
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [busyInvoiceId, setBusyInvoiceId] = useState<string | null>(null);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [detail, setDetail] = useState<GetInvoiceDetailOutput | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [issueLeaseId, setIssueLeaseId] = useState<string>("");
  const [issuePeriod, setIssuePeriod] = useState<string>(() => {
    const now = new Date();
    return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  });
  const [issueBusy, setIssueBusy] = useState(false);

  function formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
  }

  function getCompanyName(): string {
    return organization?.name ?? "Votre organisation";
  }

  function getTenantName(invoice: Invoice): string {
    return leaseMap.get(invoice.leaseId)?.tenantFullName ?? "Locataire";
  }

  function downloadInvoiceDocument(
    invoice: Invoice,
    applications?: Parameters<typeof buildInvoiceDocumentContext>[0]["applications"]
  ): void {
    const lease = leaseMap.get(invoice.leaseId);
    const context = buildInvoiceDocumentContext({
      invoice,
      lease,
      organization,
      formatDate,
      applications,
      brandPrimaryColor
    });
    const documentHtml = buildInvoiceDocumentHtml(context);

    const popup = window.open("", "_blank", "noopener,noreferrer,width=980,height=760");
    if (!popup) {
      setError("Impossible d'ouvrir la fenêtre d'impression. Vérifiez le bloqueur de pop-up.");
      return;
    }
    popup.document.open();
    popup.document.write(documentHtml);
    popup.document.close();
    popup.onload = () => {
      popup.focus();
      popup.print();
    };
  }

  const leaseMap = useMemo(
    () => new Map(leases.map((lease) => [lease.id, lease])),
    [leases]
  );

  const invoiceYears = useMemo(() => {
    return [...new Set(invoices.map((invoice) => String(invoice.invoiceYear)))].sort((left, right) =>
      right.localeCompare(left)
    );
  }, [invoices]);

  const filteredInvoices = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLocaleLowerCase("fr");

    return invoices.filter((invoice) => {
      if (yearFilter !== "all" && String(invoice.invoiceYear) !== yearFilter) {
        return false;
      }

      if (statusFilter !== "all" && invoice.status !== statusFilter) {
        return false;
      }

      if (emailStatusFilter !== "all" && invoice.emailStatus !== emailStatusFilter) {
        return false;
      }

      if (leaseFilter !== "all" && invoice.leaseId !== leaseFilter) {
        return false;
      }

      if (dueDateFrom && invoice.dueDate < dueDateFrom) {
        return false;
      }

      if (dueDateTo && invoice.dueDate > dueDateTo) {
        return false;
      }

      if (!normalizedSearch) {
        return true;
      }

      const lease = leaseMap.get(invoice.leaseId);
      const searchable = [
        invoice.invoiceNumber,
        invoice.period,
        invoice.tenantId,
        invoice.leaseId,
        lease?.tenantFullName,
        lease?.id
      ]
        .filter((value): value is string => Boolean(value))
        .join(" ")
        .toLocaleLowerCase("fr");

      return searchable.includes(normalizedSearch);
    });
  }, [dueDateFrom, dueDateTo, emailStatusFilter, invoices, leaseFilter, leaseMap, searchTerm, statusFilter, yearFilter]);

  const summary = useMemo(
    () => summarizeInvoicesByCurrency(filteredInvoices, credits),
    [credits, filteredInvoices]
  );

  function resetFilters(): void {
    setSearchTerm("");
    setStatusFilter("all");
    setEmailStatusFilter("all");
    setLeaseFilter("all");
    setDueDateFrom("");
    setDueDateTo("");
    setYearFilter("all");
  }

  async function loadInvoiceDetail(invoiceId: string): Promise<void> {
    setSelectedInvoiceId(invoiceId);
    setDetailLoading(true);
    const result = await getWithAuth<GetInvoiceDetailOutput>(`/api/invoices/${invoiceId}`).catch(requestFailed);
    if (!result.success) {
      setError(result.error);
      setDetail(null);
      setDetailLoading(false);
      return;
    }

    setDetail(result.data);
    setDetailLoading(false);
  }

  async function handleIssueInvoice(): Promise<void> {
    if (!issueLeaseId || !/^\d{4}-(0[1-9]|1[0-2])$/.test(issuePeriod)) {
      setError("Sélectionnez un bail et une période (AAAA-MM).");
      return;
    }

    const organizationId = organization?.id;
    if (!organizationId) {
      setError("Organisation introuvable.");
      return;
    }

    setIssueBusy(true);
    setError(null);
    setMessage(null);

    const result = await postWithAuth<{
      invoice: Invoice;
      legacyChargeLinked: boolean;
      ledgerChargeEventId: number | null;
    }>("/api/invoices", {
      organizationId,
      leaseId: issueLeaseId,
      period: issuePeriod
    }).catch(requestFailed);

    if (!result.success) {
      setError(result.error);
      setIssueBusy(false);
      return;
    }

    posthog.capture("invoice_issued", {
      period: issuePeriod,
      legacy_charge_linked: result.data.legacyChargeLinked
    });

    const linkedNote = result.data.legacyChargeLinked
      ? " (charge legacy liée, pas de double écriture)"
      : "";
    setMessage(
      `Facture ${result.data.invoice.invoiceNumber} émise pour ${issuePeriod}${linkedNote}.`
    );
    setIssueBusy(false);
    router.refresh();
  }

  async function handleVoidInvoice(invoiceId: string, reasonInput: string): Promise<void> {
    const reason = reasonInput.trim();
    if (reason.length < 3) {
      setError("Le motif d'annulation doit contenir au moins 3 caractères.");
      return;
    }

    setBusyInvoiceId(invoiceId);
    setError(null);
    setMessage(null);

    const result = await patchWithAuth<{ invoice: Invoice; creditAdjustedAmount: number }>(`/api/invoices/${invoiceId}`, {
      action: "void",
      reason
    }).catch(requestFailed);

    if (!result.success) {
      setError(result.error);
      setBusyInvoiceId(null);
      return;
    }

    posthog.capture("invoice_voided", {
      invoice_status: "void",
      had_credit_adjustment: result.data.creditAdjustedAmount > 0
    });

    setMessage(`Facture annulée. Ajustement crédit: ${result.data.creditAdjustedAmount.toLocaleString("fr-FR", { maximumFractionDigits: 2 })}`);
    await loadInvoiceDetail(invoiceId);
    setBusyInvoiceId(null);
    router.refresh();
  }

  return (
    <div className="workspace-page space-y-6">

      <div className="workspace-heading">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#010a19]">Factures</h1>
          <p className="text-sm text-slate-500">Factures de loyer par contrat de bail et période. L&apos;émission reste distincte de la saisie des paiements.</p>
        </div>
        <div className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-3">
          <div>
            <label className={FILTER_LABEL_CLASS}>Bail</label>
            <SearchableSelect
              label="Contrat de bail"
              value={issueLeaseId}
              placeholder={"Choisir…"}
              onChange={(choice) => setIssueLeaseId(choice)}
              options={[
                { value: "", label: "Choisir…" },
                ...leases.map((lease) => ({ value: lease.id, label: lease.tenantFullName }))
              ]}
            />
          </div>
          <div>
            <label className={FILTER_LABEL_CLASS}>Période</label>
            <input
              type="month"
              value={issuePeriod}
              onChange={(event) => setIssuePeriod(event.target.value)}
              className={FILTER_DATE_CLASS}
            />
          </div>
          <PendingButton pending={issueBusy}
            type="button"
            onClick={() => {
              void handleIssueInvoice();
            }}
            disabled={issueBusy || !issueLeaseId}
            className="hh-btn hh-btn-primary"
          >
            Émettre
          </PendingButton>
        </div>
      </div>

      <div className={FILTER_BAR_CLASS}>
        <div className={FILTER_FIELD_GROW_CLASS}>
          <label className={FILTER_LABEL_CLASS}>Rechercher</label>
          <input
            type="search" aria-label="Rechercher · Numéro, locataire, période ou bail"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Numéro, locataire, période ou bail"
            className={FILTER_INPUT_CLASS}
          />
        </div>
        <div className={FILTER_FIELD_CLASS}>
          <label className={FILTER_LABEL_CLASS}>Bail</label>
          <SearchableSelect
            label="Contrat de bail"
            value={leaseFilter}
            onChange={(choice) => setLeaseFilter(choice)}
            options={[
              { value: "all", label: "Tous les baux" },
              ...leases.map((lease) => ({ value: lease.id, label: lease.tenantFullName }))
            ]}
          />
        </div>
        <div className={FILTER_FIELD_CLASS}>
          <label className={FILTER_LABEL_CLASS}>Année</label>
          <StandardSelect
            value={yearFilter}
            onChange={(event) => setYearFilter(event.target.value)}
            className={FILTER_SELECT_CLASS}
          >
            <option value="all">Toutes</option>
            {invoiceYears.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </StandardSelect>
        </div>
        <div className={FILTER_FIELD_CLASS}>
          <label className={FILTER_LABEL_CLASS}>Statut</label>
          <StandardSelect
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as Invoice["status"] | "all")}
            className={FILTER_SELECT_CLASS}
          >
            <option value="all">Tous</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </StandardSelect>
        </div>
        <div className={FILTER_FIELD_CLASS}>
          <label className={FILTER_LABEL_CLASS}>Email</label>
          <StandardSelect
            value={emailStatusFilter}
            onChange={(event) => setEmailStatusFilter(event.target.value as Invoice["emailStatus"] | "all")}
            className={FILTER_SELECT_CLASS}
          >
            <option value="all">Tous</option>
            {Object.entries(EMAIL_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </StandardSelect>
        </div>
        <div className={FILTER_FIELD_DATE_CLASS}>
          <label className={FILTER_LABEL_CLASS} htmlFor="invoice-dueDateFrom">Du</label>
          <DateInput
            id="invoice-dueDateFrom" value={dueDateFrom}
            onChange={(event) => setDueDateFrom(event.target.value)}
            className={FILTER_DATE_CLASS}
          />
        </div>
        <div className={FILTER_FIELD_DATE_CLASS}>
          <label className={FILTER_LABEL_CLASS} htmlFor="invoice-dueDateTo">Au</label>
          <DateInput
            id="invoice-dueDateTo" value={dueDateTo}
            onChange={(event) => setDueDateTo(event.target.value)}
            className={FILTER_DATE_CLASS}
          />
        </div>
        <div className={FILTER_FIELD_ACTION_CLASS}>
          <label className={`${FILTER_LABEL_CLASS} invisible`} aria-hidden>
            Actions
          </label>
          <button type="button" onClick={resetFilters} className={`w-full ${FILTER_RESET_BUTTON_CLASS}`}>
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

      <div className="space-y-3 border-b border-slate-200 pb-3">
        {summary.length === 0 ? (
          <div className="flex flex-wrap items-center gap-8">
            <div>
              <p className="text-xs uppercase tracking-wide text-slate-500">Encours</p>
              <p className="text-xl font-semibold text-slate-900">0</p>
            </div>
          </div>
        ) : (
          summary.map((row) => (
            <div key={row.currencyCode} className="flex flex-wrap items-center gap-8">
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500">Encours {row.currencyCode}</p>
                <p className="text-xl font-semibold text-slate-900">
                  {formatInvoiceMoney(row.outstanding, row.currencyCode)}
                </p>
              </div>
              <div className="h-6 w-px bg-slate-200" />
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500">Avoirs {row.currencyCode}</p>
                <p className="text-xl font-semibold text-slate-900">
                  {formatInvoiceMoney(row.creditTotal, row.currencyCode)}
                </p>
              </div>
              <div className="h-6 w-px bg-slate-200" />
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500">Net à encaisser {row.currencyCode}</p>
                <p className="text-xl font-semibold text-slate-900">
                  {formatInvoiceMoney(row.netDue, row.currencyCode)}
                </p>
              </div>
            </div>
          ))
        )}
      </div>

      <section className="space-y-3">
        <div>
          <h2 className="text-base font-semibold text-[#010a19]">Journal des factures</h2>
          <p className="mt-1 text-sm text-slate-500">Suivi des statuts de facture et d&apos;email.</p>
        </div>

        {filteredInvoices.length === 0 ? (
          <EmptyState kind={invoices.length ? "filtered" : "empty"} title={invoices.length ? "Aucun résultat" : "Aucune facture"} />
        ) : (
          <div className="hh-table-frame overflow-hidden">
            <div className="overflow-x-auto">
              <table className="hh-table">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                  <tr>
                    <th className="px-5 py-3 text-left">N°</th>
                    <th className="px-5 py-3 text-left">Locataire</th>
                    <th className="px-5 py-3 text-left">Période</th>
                    <th className="px-5 py-3 text-left">Échéance</th>
                    <th className="hh-number px-5 py-3 text-right">Total</th>
                    <th className="px-5 py-3 text-right">Payé</th>
                    <th className="hh-number px-5 py-3 text-right">Solde</th>
                    <th className="px-5 py-3 text-left">Statut</th>
                    <th className="px-5 py-3 text-left">Email</th>
                    <th className="hh-row-actions px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredInvoices.map((invoice) => {
                    const lease = leaseMap.get(invoice.leaseId);
                    const remaining = Math.max(0, invoice.totalAmount - invoice.amountPaid);

                    return (
                      <tr
                        key={invoice.id}
                        className="cursor-pointer transition-colors hover:bg-slate-50/80"
                        tabIndex={0}
                        onClick={() => {
                          void loadInvoiceDetail(invoice.id);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            void loadInvoiceDetail(invoice.id);
                          }
                        }}
                      >
                        <td className="px-5 py-4 font-medium text-[#010a19]">{invoice.invoiceNumber}</td>
                        <td className="px-5 py-4 text-slate-600">{lease?.tenantFullName ?? "—"}</td>
                        <td className="px-5 py-4 text-slate-600">{invoice.period ?? "Ponctuelle"}</td>
                        <td className="px-5 py-4 text-slate-600">{formatDate(invoice.dueDate)}</td>
                        <td className="hh-number px-5 py-4 text-right font-medium text-[#010a19]">
                          {formatInvoiceMoney(invoice.totalAmount, invoice.currencyCode)}
                        </td>
                        <td className="px-5 py-4 text-right text-slate-700">
                          {formatInvoiceMoney(invoice.amountPaid, invoice.currencyCode)}
                        </td>
                        <td className="hh-number px-5 py-4 text-right text-slate-700">
                          {formatInvoiceMoney(remaining, invoice.currencyCode)}
                        </td>
                        <td className="px-5 py-4">
                          <StatusBadge tone={invoice.status === "paid" ? "positive" : invoice.status === "void" ? "neutral" : "pending"}>{STATUS_LABELS[invoice.status]}</StatusBadge>
                        </td>
                        <td className="px-5 py-4">
                          <StatusBadge tone={invoice.emailStatus === "sent" ? "positive" : invoice.emailStatus === "failed" ? "negative" : invoice.emailStatus === "queued" ? "pending" : "neutral"}>{EMAIL_LABELS[invoice.emailStatus]}</StatusBadge>
                        </td>
                        <td className="hh-row-actions px-5 py-4 text-right">
                          <div className="flex items-center justify-end" onClick={(event) => event.stopPropagation()}>
                            <ActionMenu pending={busyInvoiceId === invoice.id && !selectedInvoiceId}
                              items={[
                                {
                                  icon: "download", label: "Télécharger",
                                  onSelect: () => {
                                    downloadInvoiceDocument(invoice);
                                  }
                                },
                                {
                                  label: busyInvoiceId === invoice.id ? "Annulation..." : "Annuler la facture",
                                  tone: "danger",
                                  disabled: invoice.status === "void" || busyInvoiceId === invoice.id,
                                  onSelect: () => {
                                    const reason = window.prompt("Motif d'annulation");
                                    if (reason) {
                                      void handleVoidInvoice(invoice.id, reason);
                                    }
                                  }
                                }
                              ]}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {selectedInvoiceId ? (
        <div className="fixed inset-0 z-60 bg-[#010a19]/45 p-4 md:p-8">
          <div className="ml-auto h-full w-full max-w-3xl overflow-y-auto rounded-xl border border-gray-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-[#010a19]">Détail facture</h2>
                  <p className="text-sm text-gray-500">{leaseMap.get(detail?.invoice.leaseId ?? "")?.tenantFullName ?? ""}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedInvoiceId(null);
                  setDetail(null);
                }}
                className="hh-btn hh-btn-outline hh-btn-sm"
              >
                <UiIcon name="x" /> Fermer
              </button>
            </div>

            {detailLoading && detail?.invoice.id !== selectedInvoiceId ? (
              <TableSkeleton layout="panel" />
            ) : detail ? (
              <div className="space-y-6">
                <section className="rounded-xl border border-gray-300 bg-[#f4f5f7] p-4">
                  <article className="mx-auto w-full max-w-215 border border-gray-300 bg-white p-6">
                    <div className="mb-6 flex items-start justify-between gap-4">
                      <h3 className="text-3xl font-semibold tracking-[-0.02em] text-[#121826]">Facture</h3>
                      {organization?.logoUrl ? (
                        <img
                          src={organization.logoUrl}
                          alt={organization.name}
                          className="h-14 w-auto max-w-48 object-contain"
                        />
                      ) : (
                        <div className="text-right">
                          <p className="text-lg font-semibold text-[#3a40f6]">{getCompanyName()}</p>
                        </div>
                      )}
                    </div>

                    <div className="mb-4 grid grid-cols-1 gap-6 text-xs text-gray-600 md:grid-cols-2">
                      <div>
                        <p>{getCompanyName()}</p>
                        {organization?.address ? <p>{organization.address}</p> : null}
                        {organization?.contactEmail ? <p>{organization.contactEmail}</p> : null}
                        {organization?.contactPhone ? <p>{organization.contactPhone}</p> : null}
                        <p className="mt-3 font-semibold text-[#121826]">Facturé à</p>
                        <p>{getTenantName(detail.invoice)}</p>
                        {leaseMap.get(detail.invoice.leaseId)?.tenantEmail ? <p>{leaseMap.get(detail.invoice.leaseId)?.tenantEmail}</p> : null}
                      </div>

                      <div className="space-y-1 text-right">
                        <p><span className="text-gray-500">N° de facture :</span> <span className="font-semibold text-[#121826]">{detail.invoice.invoiceNumber}</span></p>
                        <p><span className="text-gray-500">Date d&apos;émission :</span> <span className="font-semibold text-[#121826]">{formatDate(detail.invoice.issueDate)}</span></p>
                        <p><span className="text-gray-500">Date d&apos;échéance :</span> <span className="font-semibold text-[#121826]">{formatDate(detail.invoice.dueDate)}</span></p>
                        <p><span className="text-gray-500">Référence :</span> <span className="font-semibold text-[#121826]">{detail.invoice.id.slice(0, 8).toUpperCase()}</span></p>
                      </div>
                    </div>

                    <div className="mb-3 grid grid-cols-2 overflow-hidden border border-gray-400 text-xs md:grid-cols-4">
                      <div className="bg-[#5f5ff6] p-2 text-white">
                        <p className="text-[10px] uppercase tracking-[0.06em] text-blue-100">N° de facture</p>
                        <p className="font-semibold">{detail.invoice.invoiceNumber}</p>
                      </div>
                      <div className="bg-[#5f5ff6] p-2 text-white">
                        <p className="text-[10px] uppercase tracking-[0.06em] text-blue-100">Date d&apos;émission</p>
                        <p className="font-semibold">{formatDate(detail.invoice.issueDate)}</p>
                      </div>
                      <div className="bg-[#5f5ff6] p-2 text-white">
                        <p className="text-[10px] uppercase tracking-[0.06em] text-blue-100">Date d&apos;échéance</p>
                        <p className="font-semibold">{formatDate(detail.invoice.dueDate)}</p>
                      </div>
                      <div className="bg-[#2b2f38] p-2 text-white">
                        <p className="text-[10px] uppercase tracking-[0.06em] text-gray-300">Total</p>
                        <p className="font-semibold">{detail.invoice.totalAmount.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {detail.invoice.currencyCode}</p>
                      </div>
                    </div>

                    <table className="w-full border border-gray-400 text-xs">
                      <thead className="bg-[#2b2f38] text-white">
                        <tr>
                          <th className="px-3 py-2 text-left font-medium">Description</th>
                          <th className="px-3 py-2 text-left font-medium">Quantité</th>
                          <th className="px-3 py-2 text-left font-medium">Prix unitaire</th>
                          <th className="px-3 py-2 text-right font-medium">Montant</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="border-b border-gray-300">
                          <td className="px-3 py-2">{detail.invoice.period ?? "Facture ponctuelle"}</td>
                          <td className="px-3 py-2">1</td>
                          <td className="px-3 py-2">{detail.invoice.totalAmount.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                          <td className="px-3 py-2 text-right">{detail.invoice.totalAmount.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        </tr>
                        {detail.invoice.amountPaid > 0 ? (
                          <tr className="border-b border-gray-300">
                            <td className="px-3 py-2">Montant déjà payé</td>
                            <td className="px-3 py-2">1</td>
                            <td className="px-3 py-2">- {detail.invoice.amountPaid.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                            <td className="px-3 py-2 text-right">- {detail.invoice.amountPaid.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                          </tr>
                        ) : null}
                        <tr>
                          <td className="px-3 py-2 text-right font-semibold" colSpan={3}>Total ({detail.invoice.currencyCode})</td>
                          <td className="px-3 py-2 text-right font-semibold">{Math.max(0, detail.invoice.totalAmount - detail.invoice.amountPaid).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        </tr>
                      </tbody>
                    </table>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600">
                      <p>Statut facture: <span className="font-semibold text-[#121826]">{STATUS_LABELS[detail.invoice.status]}</span></p>
                      <p>Statut email: <span className="font-semibold text-[#121826]">{EMAIL_LABELS[detail.invoice.emailStatus]}</span></p>
                      {detail.invoice.paidAt ? <p>Payée le: <span className="font-semibold text-[#121826]">{formatDate(detail.invoice.paidAt)}</span></p> : null}
                    </div>
                  </article>
                  <div className="mt-4 flex justify-end" onClick={(event) => event.stopPropagation()}>
                    <ActionMenu pending={busyInvoiceId === detail.invoice.id}
                      items={[
                        {
                          icon: "download", label: "Télécharger",
                          onSelect: () => {
                            downloadInvoiceDocument(detail.invoice, detail.applications);
                          }
                        },
                        {
                          label: busyInvoiceId === detail.invoice.id ? "Annulation..." : "Annuler la facture",
                          tone: "danger",
                          disabled: detail.invoice.status === "void" || busyInvoiceId === detail.invoice.id,
                          onSelect: () => {
                            const reason = window.prompt("Motif d'annulation");
                            if (reason) {
                              void handleVoidInvoice(detail.invoice.id, reason);
                            }
                          }
                        }
                      ]}
                    />
                  </div>
                </section>

                <section className="hh-card">
                  <h3 className="text-base font-semibold text-[#010a19]">Paiements appliqués</h3>
                  {detail.applications.length === 0 ? (
                    <p className="mt-2 text-sm text-gray-500">Aucune application.</p>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {detail.applications.map((application) => (
                        <div key={application.id} className="rounded-lg border border-gray-100 bg-gray-50 px-3 py-2 text-sm text-gray-700">
                          <span className="font-medium text-[#010a19]">{application.appliedAmount.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} {detail.invoice.currencyCode}</span>
                          {" · "}
                          {formatDate(application.appliedAtIso)}
                          {application.originalAmount != null &&
                          application.originalCurrencyCode &&
                          application.appliedRate != null ? (
                            <span className="mt-1 block text-xs text-slate-500">
                              FX: {application.originalAmount.toLocaleString("fr-FR", { maximumFractionDigits: 2 })}{" "}
                              {application.originalCurrencyCode} @ {application.appliedRate}
                              {application.convertedAmount != null
                                ? ` → ${application.convertedAmount.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} ${detail.invoice.currencyCode}`
                                : ""}
                            </span>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  )}
                </section>

              </div>
            ) : (
              <p role="alert" className="text-sm text-red-600">{error || "Détail indisponible."}</p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
