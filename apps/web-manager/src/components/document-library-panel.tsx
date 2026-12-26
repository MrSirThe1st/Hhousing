"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { NotificationChannelDeliveryStatus } from "@hhousing/api-contracts";
import type { Document, DocumentVersion } from "@hhousing/domain";
import { useRouter } from "next/navigation";
import { getWithAuth, patchWithAuth, postWithAuth } from "../lib/api-client";
import { frenchDate } from "../lib/display-date";
import { documentTitle, getDocumentExpiry } from "../lib/document-workspace";
import { documentAuthenticatedFileHref } from "../lib/storage/documents-storage-paths";
import ActionMenu from "./action-menu";
import CreateSuccessBanner from "./create-success-banner";
import DocumentWorkspaceEditor from "./document-workspace-editor";
import { DOCUMENT_CATEGORIES, type DocumentAssociation, type DocumentRecipient } from "./document-workspace-types";
import EmptyState from "./empty-state";
import { FinancialDocumentDialog } from "./financial-document-dialog";
import { requestFailed } from "./request-feedback";
import ResponsiveTable from "./responsive-table";
import { SearchableSelect } from "./searchable-select";
import { normalizeSelectionSearch } from "./selection-options";
import { StandardSelect } from "./standard-select";
import StatusBadge from "./status-badge";
import UiIcon from "./ui-icon";
import UniversalLoadingState, { PendingButton } from "./universal-loading-state";

const TABS = [
  ["all", "Tous les documents"], ["categories", "Catégories"], ["due", "Documents à échéance"], ["archived", "Archives"]
] as const;

type Dialog = { mode: "create" } | { mode: "edit" | "version" | "history" | "send" | "archive"; document: Document };
type VersionView = Pick<DocumentVersion, "versionNumber" | "fileName" | "fileSize" | "uploadedAtIso">;

function fileHref(documentId: string, download = false, version?: number) {
  const search = new URLSearchParams();
  if (download) search.set("download", "1");
  if (version) search.set("version", String(version));
  return documentAuthenticatedFileHref(documentId) + (search.size ? `?${search}` : "");
}

function DocumentHistory({ document, onClose }: { document: Document; onClose: () => void }) {
  const [versions, setVersions] = useState<VersionView[]>();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void getWithAuth<{ versions: VersionView[] }>(`/api/documents/${document.id}`).catch(requestFailed).then(result => {
      if (!active) return;
      if (result.success) setVersions(result.data.versions);
      else setError(result.error);
    });
    return () => { active = false; };
  }, [document.id]);

  return <FinancialDocumentDialog title="Historique des versions" onClose={onClose}>
    <p className="mb-3 break-words text-sm text-slate-500">{documentTitle(document)}</p>
    {error ? <p className="hh-error" role="alert">{error}</p> : !versions
      ? <UniversalLoadingState size="compact" minHeightClassName="min-h-24" />
      : <ul className="divide-y divide-slate-200 dark:divide-slate-700">
        {[
          { versionNumber: document.versionNumber ?? 1, fileName: document.fileName,
            uploadedAtIso: document.versionUploadedAtIso ?? document.createdAtIso, current: true },
          ...versions.map(version => ({ ...version, current: false }))
        ].map(version => <li key={version.versionNumber} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <div className="min-w-0">
            <p className="break-words text-sm font-semibold">Version {version.versionNumber}{version.current ? " · Actuelle" : ""}</p>
            <p className="break-words text-xs text-slate-500">{version.fileName} · {frenchDate(version.uploadedAtIso.slice(0, 10))}</p>
          </div>
          <div className="flex gap-2">
            <a className="hh-btn hh-btn-outline hh-btn-sm" href={fileHref(document.id, false, version.current ? undefined : version.versionNumber)}
              target="_blank" rel="noreferrer">Aperçu</a>
            <a className="hh-btn hh-btn-outline hh-btn-sm" href={fileHref(document.id, true, version.current ? undefined : version.versionNumber)}>Télécharger</a>
          </div>
        </li>)}
      </ul>}
  </FinancialDocumentDialog>;
}

function DocumentSend({ document, recipients, onClose, onSent }: {
  document: Document; recipients: DocumentRecipient[]; onClose: () => void; onSent: (message: string) => void;
}) {
  const [kind, setKind] = useState<"tenant" | "email">("tenant");
  const [tenantId, setTenantId] = useState(document.attachmentType === "tenant" &&
    recipients.some(tenant => tenant.id === document.attachmentId) ? document.attachmentId ?? "" : "");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);

  async function send() {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    const result = await postWithAuth<{ notifications: NotificationChannelDeliveryStatus[] }>(
      `/api/documents/${document.id}/send`, kind === "tenant" ? { kind, tenantId } : { kind, email: email.trim() }
    ).catch(requestFailed);
    if (!result.success) setError(result.error);
    else if (result.data.notifications.some(item => item.status === "sent")) {
      const status = result.data.notifications.map(item =>
        `${item.channel === "whatsapp" ? "WhatsApp" : "E-mail"} : ${item.status === "sent" ? "accepté par le prestataire" : item.status === "failed" ? "échec" : "ignoré"}`
      ).join(" · ");
      onSent(status);
    } else {
      setError(result.data.notifications.some(item => item.status === "failed")
        ? "L’envoi a échoué." : "Aucun canal d’envoi disponible pour ce destinataire.");
    }
    setBusy(false);
    submitting.current = false;
  }

  return <FinancialDocumentDialog title="Envoyer le document" onClose={onClose} busy={busy}>
    <form className="space-y-4" onSubmit={event => { event.preventDefault(); void send(); }}>
      <p className="break-words text-sm text-slate-500">{documentTitle(document)}</p>
      <label className="block text-sm"><span className="mb-1 block">Destinataire</span>
        <StandardSelect className="w-full" value={kind} disabled={busy} onChange={event => setKind(event.target.value as typeof kind)}>
          <option value="tenant">Locataire</option><option value="email">Adresse e-mail</option>
        </StandardSelect>
      </label>
      {kind === "tenant" ? <div>
        <label htmlFor="document-recipient" className="mb-1 block text-sm">Locataire</label>
        <SearchableSelect id="document-recipient" label="Locataire" placeholder="Choisir un locataire…"
          options={recipients.map(recipient => ({ value: recipient.id, label: recipient.label, description: recipient.description }))}
          value={tenantId} onChange={setTenantId} disabled={busy} />
      </div> : <label className="block text-sm"><span className="mb-1 block">Adresse e-mail</span>
        <input className="w-full" type="email" required value={email} disabled={busy} onChange={event => setEmail(event.target.value)} />
      </label>}
      {error && <p role="alert" className="hh-error text-sm">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="hh-btn hh-btn-outline" disabled={busy} onClick={onClose}>Annuler</button>
        <PendingButton type="submit" className="hh-btn hh-btn-primary" pending={busy} disabled={kind === "tenant" && !tenantId}>Envoyer</PendingButton>
      </div>
    </form>
  </FinancialDocumentDialog>;
}

export default function DocumentLibraryPanel({ organizationId, documents, associations, recipients, writable, canSend, unavailable }: {
  organizationId: string; documents: Document[]; associations: DocumentAssociation[]; recipients: DocumentRecipient[];
  writable: boolean; canSend: boolean; unavailable?: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<typeof TABS[number][0]>("all");
  const [category, setCategory] = useState("");
  const [associationType, setAssociationType] = useState("");
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const active = documents.filter(document => !document.archivedAtIso);
  const links = useMemo(() => new Map(associations.map(item => [`${item.type}:${item.id}`, item])), [associations]);
  const associationLabel = (document: Document) => {
    const item = links.get(`${document.attachmentType}:${document.attachmentId}`);
    return item ? [item.label, item.description].filter(Boolean).join(" · ") : document.attachmentId ? "Rattaché" : "Sans association";
  };
  const normalizedSearch = normalizeSelectionSearch(search);
  const matching = documents.filter(document =>
    Boolean(document.archivedAtIso) === (tab === "archived")
      && (tab !== "due" || Boolean(document.expiresOn))
      && (!category || document.documentType === category)
      && (!associationType || document.attachmentType === associationType)
      && normalizeSelectionSearch([documentTitle(document), document.description, document.fileName,
        DOCUMENT_CATEGORIES[document.documentType], associationLabel(document)].join(" ")).includes(normalizedSearch)
  );
  if (tab === "due") matching.sort((a, b) => (a.expiresOn ?? "").localeCompare(b.expiresOn ?? ""));

  function saved(nextMessage: string) {
    setDialog(null);
    setError("");
    setMessage(nextMessage);
    router.refresh();
  }

  async function toggleArchive(document: Document) {
    if (busy) return;
    setBusy(true);
    setError("");
    const action = document.archivedAtIso ? "restore" : "archive";
    const result = await patchWithAuth<Document>(`/api/documents/${document.id}`, { action }).catch(requestFailed);
    if (result.success) saved(action === "restore" ? "Document restauré." : "Document archivé.");
    else setError(result.error);
    setBusy(false);
  }

  const name = (document: Document) => <div className="min-w-0">
    <a href={fileHref(document.id)} target="_blank" rel="noreferrer"
      className="break-words font-semibold text-[var(--brand-primary,var(--color-primary))] hover:underline">{documentTitle(document)}</a>
    {document.description && <p title={document.description} className="line-clamp-2 break-words text-xs text-slate-500 dark:text-slate-400">{document.description}</p>}
  </div>;
  const expiry = (document: Document) => {
    const status = getDocumentExpiry(document.expiresOn);
    return <div>
      <StatusBadge tone={status === "expired" ? "negative" : status === "soon" ? "pending" : "positive"}>
        {status === "expired" ? "Expiré" : status === "soon" ? "Expire bientôt" : "Valide"}
      </StatusBadge>
      {document.expiresOn && <p className="mt-1 text-xs text-slate-500">{frenchDate(document.expiresOn)}</p>}
    </div>;
  };
  const menu = (document: Document) => <ActionMenu floating items={[
    { icon: "eye", label: "Aperçu", onSelect: () => window.open(fileHref(document.id), "_blank", "noopener,noreferrer") },
    { icon: "download", label: "Télécharger", href: fileHref(document.id, true) },
    { label: "Historique des versions", onSelect: () => setDialog({ mode: "history", document }) },
    ...(canSend && !document.archivedAtIso ? [{ label: "Envoyer", onSelect: () => setDialog({ mode: "send", document }) }] : []),
    ...(writable ? [
      { icon: "pencil" as const, label: "Modifier", onSelect: () => setDialog({ mode: "edit", document }) },
      ...(!document.archivedAtIso ? [{ label: "Ajouter une version", onSelect: () => setDialog({ mode: "version", document }) }] : []),
      { label: document.archivedAtIso ? "Restaurer" : "Archiver", onSelect: () => {
        setError("");
        setDialog({ mode: "archive", document });
      } }
    ] : [])
  ]} />;

  return <div className="workspace-page space-y-5">
    <header className="workspace-heading">
      <h1 className="text-2xl font-semibold tracking-tight">Documents</h1>
      {writable && <button type="button" className="hh-btn hh-btn-primary" onClick={() => setDialog({ mode: "create" })}>
        <UiIcon name="plus" /> Ajouter un document
      </button>}
    </header>
    {message && <CreateSuccessBanner message={message} />}
    {error && dialog?.mode !== "archive" && <p role="alert" className="hh-error">{error}</p>}
    <nav className="hh-tabs flex-wrap sm:flex-nowrap" aria-label="Vues des documents">
      {TABS.map(([value, label]) => <button type="button" key={value} aria-pressed={tab === value}
        onClick={() => { setTab(value); setCategory(""); }}>{label}</button>)}
    </nav>
    {tab === "categories" && <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {Object.entries(DOCUMENT_CATEGORIES).map(([value, label]) => <button key={value} type="button"
        aria-pressed={category === value} className="hh-btn hh-btn-outline justify-between"
        onClick={() => setCategory(category === value ? "" : value)}>
        {label}<span className="tabular-nums">{active.filter(document => document.documentType === value).length}</span>
      </button>)}
    </div>}
    <div className="flex flex-wrap items-end gap-3">
      <label className="min-w-0 basis-full text-sm sm:flex-1"><span className="mb-1 block">Rechercher</span>
        <input type="search" className="hh-filter-input w-full" placeholder="Titre, description ou association" value={search}
          onChange={event => setSearch(event.target.value)} />
      </label>
      <label className="min-w-0 flex-1 text-sm sm:flex-none"><span className="mb-1 block">Catégorie</span>
        <StandardSelect className="w-full" value={category} onChange={event => setCategory(event.target.value)}>
          <option value="">Toutes les catégories</option>
          {Object.entries(DOCUMENT_CATEGORIES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </StandardSelect>
      </label>
      <label className="min-w-0 flex-1 text-sm sm:flex-none"><span className="mb-1 block">Association</span>
        <StandardSelect className="w-full" value={associationType} onChange={event => setAssociationType(event.target.value)}>
          <option value="">Toutes les associations</option>
          <option value="property">Biens</option><option value="unit">Logements</option><option value="tenant">Locataires</option>
          <option value="lease">Contrats de bail</option><option value="owner">Propriétaires</option>
        </StandardSelect>
      </label>
    </div>
    <ResponsiveTable framed data={matching} keyExtractor={document => document.id}
      emptyState={<EmptyState kind={unavailable ? "unavailable" : search || category || associationType ? "filtered" : "empty"}
        title={unavailable ? "Documents indisponibles" : tab === "archived" ? "Aucun document archivé" : "Aucun document correspondant"} />}
      columns={[
        { header: "Document", render: name },
        { header: "Catégorie", render: document => DOCUMENT_CATEGORIES[document.documentType] },
        { header: "Association", render: associationLabel },
        { header: "Ajouté le", render: document => frenchDate(document.createdAtIso.slice(0, 10)) },
        { header: "Échéance", render: expiry },
        { header: "Actions", className: "text-right", render: menu }
      ]}
      renderMobileCard={document => <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">{name(document)}{menu(document)}</div>
        <p className="text-sm text-slate-500">{DOCUMENT_CATEGORIES[document.documentType]} · {associationLabel(document)}</p>
        <div className="flex justify-between gap-2 text-sm">{expiry(document)}<span>Ajouté le {frenchDate(document.createdAtIso.slice(0, 10))}</span></div>
      </div>}
    />
    {dialog?.mode === "history" && <DocumentHistory document={dialog.document} onClose={() => setDialog(null)} />}
    {dialog?.mode === "send" && <DocumentSend document={dialog.document} recipients={recipients}
      onClose={() => setDialog(null)} onSent={saved} />}
    {dialog?.mode === "archive" && <FinancialDocumentDialog title={dialog.document.archivedAtIso ? "Restaurer le document" : "Archiver le document"}
      busy={busy} onClose={() => { setDialog(null); setError(""); }}>
      <p className="mb-3 break-words text-sm">{documentTitle(dialog.document)}</p>
      <p className="mb-3 text-sm text-slate-500">Le fichier et son historique sont conservés.</p>
      {error && <p role="alert" className="hh-error">{error}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className="hh-btn hh-btn-outline" disabled={busy} onClick={() => setDialog(null)}>Annuler</button>
        <PendingButton type="button" className="hh-btn hh-btn-primary" pending={busy} onClick={() => void toggleArchive(dialog.document)}>
          {dialog.document.archivedAtIso ? "Restaurer" : "Archiver"}
        </PendingButton>
      </div>
    </FinancialDocumentDialog>}
    {dialog && (dialog.mode === "create" || dialog.mode === "edit" || dialog.mode === "version") &&
      <DocumentWorkspaceEditor mode={dialog.mode} organizationId={organizationId} associations={associations}
        document={dialog.mode === "create" ? undefined : dialog.document} onClose={() => setDialog(null)}
        onSaved={(_, nextMessage) => saved(nextMessage)} />}
  </div>;
}
