"use client";

import { SearchableSelect } from "@/components/searchable-select";
import { StandardSelect } from "@/components/standard-select";

import { requestFailed } from "@/components/request-feedback";
import CreateSuccessBanner from "./create-success-banner";
import { InvoiceIssueDialog } from "./invoice-issue-dialog";
import ResponsiveTable from "./responsive-table";
import { ALL_DOCUMENT_PERIODS, FinancialDocumentFilters, DocumentFilterPopover, documentDateMatches, type DocumentPeriod } from "./financial-document-filters";
import { normalizeSelectionSearch } from "./selection-options";
import EmptyState from "@/components/empty-state";
import StatusBadge from "@/components/status-badge";
import UiIcon from "@/components/ui-icon";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { GetInvoiceDetailOutput, IssueInvoiceOutput, LeaseWithTenantView } from "@hhousing/api-contracts";
import type { Invoice, LeaseCreditBalance, Organization } from "@hhousing/domain";
import { getWithAuth, patchWithAuth } from "../lib/api-client";
import TableSkeleton from "./table-skeleton";
import ActionMenu from "./action-menu";
import { buildInvoiceDocumentContext, buildInvoiceDocumentHtml } from "../lib/invoices/invoice-document";
import { formatInvoiceMoney, summarizeInvoicesByCurrency } from "../lib/invoices/invoice-summary";
import posthog from "posthog-js";

type InvoiceManagementPanelProps = {
  invoices: Invoice[];
  leases: LeaseWithTenantView[];
  credits: LeaseCreditBalance[];
  organization: Organization | null;
  brandPrimaryColor?: string | null;
  writable: boolean;
  properties: { id: string; name: string; units: { id: string; label: string }[] }[];
};


const STATUS_LABELS: Record<Invoice["status"], string> = {
  issued: "Impayée",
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

const INVOICE_TABS = [
  ["all", "Toutes"], ["issued", "Impayées"], ["partial", "Partielles"], ["paid", "Payées"], ["void", "Annulées"]
] as const;

type InvoiceFilters = { property: string; lease: string; currency: string; email: string };
const EMPTY_FILTERS: InvoiceFilters = { property: "", lease: "", currency: "", email: "" };

export default function InvoiceManagementPanel({
  invoices,
  leases,
  credits,
  organization,
  brandPrimaryColor = null,
  writable,
  properties
}: InvoiceManagementPanelProps): React.ReactElement {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<Invoice["status"] | "all">("all");
  const [period, setPeriod] = useState<DocumentPeriod>(ALL_DOCUMENT_PERIODS);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [draftFilters, setDraftFilters] = useState(EMPTY_FILTERS);
  const [issuing, setIssuing] = useState(false);
  const [busyInvoiceId, setBusyInvoiceId] = useState<string | null>(null);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [detail, setDetail] = useState<GetInvoiceDetailOutput | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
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

    const popup = window.open("", "_blank", "width=980,height=760");
    if (!popup) {
      setError("Impossible d'ouvrir la fenêtre d'impression. Vérifiez le bloqueur de pop-up.");
      return;
    }
    popup.opener = null;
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

  const unitMap = useMemo(() => new Map(properties.flatMap(property => property.units.map(unit =>
    [unit.id, { propertyId: property.id, propertyName: property.name, unitLabel: unit.label }] as const
  ))), [properties]);

  const leasesWithLabels = leases.map(lease => {
    const unit = unitMap.get(lease.unitId);
    return { value: lease.id, label: lease.tenantFullName,
      description: [unit?.propertyName, unit?.unitLabel, lease.tenantEmail].filter(Boolean).join(" · ") };
  });
  const currencies = [...new Set(invoices.map(invoice => invoice.currencyCode))].sort();
  const activeFilterCount = Object.values(filters).filter(Boolean).length;
  const matchingInvoices = useMemo(() => {
    const query = normalizeSelectionSearch(searchTerm);
    return invoices.filter(invoice => {
      const lease = leaseMap.get(invoice.leaseId);
      const unit = lease && unitMap.get(lease.unitId);
      return (!filters.property || unit?.propertyId === filters.property)
        && (!filters.lease || invoice.leaseId === filters.lease)
        && (!filters.currency || invoice.currencyCode === filters.currency)
        && (!filters.email || invoice.emailStatus === filters.email)
        && documentDateMatches(invoice.dueDate, period)
        && normalizeSelectionSearch([invoice.invoiceNumber, invoice.period, invoice.tenantId,
          invoice.leaseId, lease?.tenantFullName, unit?.propertyName, unit?.unitLabel].join(" ")).includes(query);
    });
  }, [filters, invoices, leaseMap, period, searchTerm, unitMap]);
  const filteredInvoices = matchingInvoices.filter(invoice => statusFilter === "all" || invoice.status === statusFilter);
  const summary = summarizeInvoicesByCurrency(matchingInvoices, credits);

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

  function handleIssued(result: IssueInvoiceOutput, period: string): void {
    posthog.capture("invoice_issued", {
      period,
      legacy_charge_linked: result.legacyChargeLinked
    });
    setMessage(`Facture ${result.invoice.invoiceNumber} émise pour ${period}.`);
    setIssuing(false);
    router.refresh();
  }

  async function handleVoidInvoice(invoiceId: string, reasonInput: string): Promise<void> {
    if (!writable) return;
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

  const invoiceMenu = (invoice: Invoice) => <ActionMenu floating pending={busyInvoiceId === invoice.id}
    items={[
      { icon: "eye", label: "Voir la facture", onSelect: () => { void loadInvoiceDetail(invoice.id); } },
      { icon: "download", label: "Télécharger", onSelect: () => downloadInvoiceDocument(invoice) },
      ...(writable ? [{
        label: "Annuler la facture", tone: "danger" as const, disabled: invoice.status === "void",
        onSelect: () => {
          const reason = window.prompt("Motif d’annulation");
          if (reason) void handleVoidInvoice(invoice.id, reason);
        }
      }] : [])
    ]} />;
  const invoiceTitle = (invoice: Invoice) => <div>
    <button type="button" className="font-semibold text-[var(--brand-primary,var(--color-primary))] hover:underline" onClick={() => void loadInvoiceDetail(invoice.id)}>
      {invoice.invoiceNumber}
    </button>
    <p className="text-sm text-slate-500 dark:text-slate-400">{getTenantName(invoice)}</p>
  </div>;
  const amounts = (invoice: Invoice) => <div>
    <p className="font-semibold tabular-nums">{formatInvoiceMoney(invoice.totalAmount, invoice.currencyCode)}</p>
    {invoice.status !== "void" && <p className="text-xs text-slate-500 dark:text-slate-400">
      Solde {formatInvoiceMoney(Math.max(0, invoice.totalAmount - invoice.amountPaid), invoice.currencyCode)}
    </p>}
  </div>;
  const statuses = (invoice: Invoice) => <div>
    <StatusBadge tone={invoice.status === "paid" ? "positive" : invoice.status === "void" ? "neutral" : "pending"}>
      {STATUS_LABELS[invoice.status]}
    </StatusBadge>
    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">E-mail · {EMAIL_LABELS[invoice.emailStatus]}</p>
  </div>;

  return (
    <div className="workspace-page space-y-5">
      <div className="workspace-heading">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Factures</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Factures de loyer et suivi des règlements.</p>
        </div>
        {writable && organization && <button type="button" className="hh-btn hh-btn-primary"
          onClick={() => { setMessage(null); setError(null); setIssuing(true); }}>
          <UiIcon name="plus" /> Émettre une facture
        </button>}
      </div>

      {message && <CreateSuccessBanner message={message} />}
      {error && <p role="alert" className="hh-error">{error}</p>}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {([["Total facturé", "billed"], ["Encaissé", "collected"], ["Reste à encaisser", "outstanding"]] as const).map(([label, metric]) => (
          <section key={metric} className="hh-card min-w-0">
            <h2 className="text-sm font-medium text-slate-500 dark:text-slate-400">{label}</h2>
            {summary.length === 0 ? <p className="mt-2 text-xl font-semibold">—</p> : summary.map(row => (
              <div key={row.currencyCode} className="mt-2">
                <p className="break-words text-xl font-semibold tabular-nums">{formatInvoiceMoney(row[metric], row.currencyCode)}</p>
                {metric === "outstanding" && row.creditTotal > 0 && <p className="text-xs text-slate-500 dark:text-slate-400">
                  Avoirs {formatInvoiceMoney(row.creditTotal, row.currencyCode)} · Net {formatInvoiceMoney(row.netDue, row.currencyCode)}
                </p>}
              </div>
            ))}
          </section>
        ))}
      </div>

      <FinancialDocumentFilters search={searchTerm} onSearch={setSearchTerm}
        placeholder="N° de facture, locataire ou bien" period={period} onPeriod={setPeriod}
        periodLabel="Période d’échéance"
        secondary={<DocumentFilterPopover count={activeFilterCount}
          onOpen={() => setDraftFilters(filters)}
          onApply={() => setFilters(draftFilters)} onReset={() => setFilters(EMPTY_FILTERS)}>
          <div>
            <label htmlFor="invoice-property" className="mb-1 block text-sm">Bien</label>
            <SearchableSelect id="invoice-property" label="Bien" value={draftFilters.property}
              onChange={property => setDraftFilters(current => ({ ...current, property }))}
              options={[{ value: "", label: "Tous les biens" }, ...properties.map(property => ({ value: property.id, label: property.name }))]}
              placeholder="Tous les biens" />
          </div>
          <div>
            <label htmlFor="invoice-lease" className="mb-1 block text-sm">Contrat de bail</label>
            <SearchableSelect id="invoice-lease" label="Contrat de bail" value={draftFilters.lease}
              onChange={lease => setDraftFilters(current => ({ ...current, lease }))}
              options={[{ value: "", label: "Tous les contrats de bail" }, ...leasesWithLabels]}
              placeholder="Tous les contrats de bail" />
          </div>
          <label className="block text-sm">
            <span className="mb-1 block">Devise</span>
            <StandardSelect className="w-full" value={draftFilters.currency}
              onChange={event => setDraftFilters(current => ({ ...current, currency: event.target.value }))}>
              <option value="">Toutes les devises</option>
              {currencies.map(code => <option key={code}>{code}</option>)}
            </StandardSelect>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block">Statut d’envoi</span>
            <StandardSelect className="w-full" value={draftFilters.email}
              onChange={event => setDraftFilters(current => ({ ...current, email: event.target.value }))}>
              <option value="">Tous les statuts d’envoi</option>
              {Object.entries(EMAIL_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </StandardSelect>
          </label>
        </DocumentFilterPopover>}
      />

      <div className="hh-tabs" role="group" aria-label="Statut des factures">
        {INVOICE_TABS.map(([value, label]) => <button key={value} type="button" aria-pressed={statusFilter === value}
          onClick={() => setStatusFilter(value)}>{label}</button>)}
      </div>

      <ResponsiveTable framed data={filteredInvoices} keyExtractor={invoice => invoice.id}
        emptyState={<EmptyState kind={invoices.length ? "filtered" : "empty"} title={invoices.length ? "Aucun résultat" : "Aucune facture"} />}
        columns={[
          { header: "Facture", render: invoiceTitle },
          { header: "Échéance", render: invoice => <div>{formatDate(invoice.dueDate)}<p className="text-xs text-slate-500">{invoice.period ?? "Ponctuelle"}</p></div> },
          { header: "Montant", className: "text-right", render: amounts },
          { header: "Statut", render: statuses },
          { header: "Actions", className: "text-right", render: invoiceMenu }
        ]}
        renderMobileCard={invoice => <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">{invoiceTitle(invoice)}{invoiceMenu(invoice)}</div>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>{amounts(invoice)}<p className="text-xs text-slate-500">Échéance {formatDate(invoice.dueDate)}</p></div>
            {statuses(invoice)}
          </div>
        </div>}
      />
      {issuing && organization && <InvoiceIssueDialog organizationId={organization.id} options={leasesWithLabels}
        onClose={() => setIssuing(false)} onIssued={handleIssued} />}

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
                          <p className="text-lg font-semibold text-[var(--brand-primary,var(--color-primary))]">{getCompanyName()}</p>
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
                      <div className="bg-[var(--brand-primary,var(--color-primary))] p-2 text-white">
                        <p className="text-[10px] uppercase tracking-[0.06em] text-white/85">N° de facture</p>
                        <p className="font-semibold">{detail.invoice.invoiceNumber}</p>
                      </div>
                      <div className="bg-[var(--brand-primary,var(--color-primary))] p-2 text-white">
                        <p className="text-[10px] uppercase tracking-[0.06em] text-white/85">Date d&apos;émission</p>
                        <p className="font-semibold">{formatDate(detail.invoice.issueDate)}</p>
                      </div>
                      <div className="bg-[var(--brand-primary,var(--color-primary))] p-2 text-white">
                        <p className="text-[10px] uppercase tracking-[0.06em] text-white/85">Date d&apos;échéance</p>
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
                    <ActionMenu floating pending={busyInvoiceId === detail.invoice.id}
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
                          disabled: !writable || detail.invoice.status === "void" || busyInvoiceId === detail.invoice.id,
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
