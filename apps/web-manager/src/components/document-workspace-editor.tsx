"use client";

import { useRef, useState } from "react";
import type { Document, DocumentType } from "@hhousing/domain";
import { patchWithAuth, postWithAuth } from "../lib/api-client";
import { createSupabaseBrowserClient } from "../lib/supabase/browser";
import DateInput from "./date-input";
import { FinancialDocumentDialog } from "./financial-document-dialog";
import FileUpload from "./file-upload";
import { requestFailed } from "./request-feedback";
import { SearchableSelect } from "./searchable-select";
import { StandardSelect } from "./standard-select";
import { PendingButton } from "./universal-loading-state";
import { DOCUMENT_ASSOCIATIONS, DOCUMENT_CATEGORIES, type DocumentAssociation } from "./document-workspace-types";

type EditorProps = {
  mode: "create" | "edit" | "version";
  document?: Document;
  organizationId: string;
  associations: DocumentAssociation[];
  onClose: () => void;
  onSaved: (document: Document, message: string) => void;
};

export default function DocumentWorkspaceEditor({ mode, document, organizationId, associations, onClose, onSaved }: EditorProps) {
  const [title, setTitle] = useState(document?.title ?? document?.fileName ?? "");
  const [description, setDescription] = useState(document?.description ?? "");
  const [expiresOn, setExpiresOn] = useState(document?.expiresOn ?? "");
  const [category, setCategory] = useState<DocumentType>(document?.documentType ?? "other");
  const [association, setAssociation] = useState(document?.attachmentType && document.attachmentId
    ? `${document.attachmentType}:${document.attachmentId}` : "");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const uploaded = useRef<{ file: File; path: string } | null>(null);

  async function save() {
    if (pending.current || (mode !== "edit" && !file)) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const link = associations.find(item => `${item.type}:${item.id}` === association);
      if (association && !link) { setError("Sélectionnez une association disponible."); return; }
      const metadata = {
        title: title.trim(), description: description.trim() || null, expiresOn: expiresOn || null,
        documentType: category, attachmentType: link?.type ?? null, attachmentId: link?.id ?? null
      };

      if (mode === "edit" && document) {
        const result = await patchWithAuth<Document>(`/api/documents/${document.id}`, { action: "edit", metadata }).catch(requestFailed);
        if (result.success) onSaved(result.data, "Informations enregistrées.");
        else setError(result.error);
        return;
      }
      if (!file) return;
      const fileName = file.name.normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9._-]/gi, "_").slice(-180);
      let path = uploaded.current?.file === file ? uploaded.current.path : "";
      if (!path) {
        const folder = mode === "version" && document ? document.id : "new";
        path = `${organizationId}/workspace/${folder}/${crypto.randomUUID()}/f-${fileName}`;
        const storage = createSupabaseBrowserClient().storage.from("documents");
        const { error: uploadError } = await storage.upload(path, file, { upsert: false });
        if (uploadError) { setError("Le téléversement a échoué. Vérifiez le fichier et réessayez."); return; }
        uploaded.current = { file, path };
      }
      const upload = { fileName: file.name, fileUrl: path, fileSize: file.size, mimeType: file.type || "application/octet-stream" };
      const result = mode === "version" && document
        ? await patchWithAuth<Document>(`/api/documents/${document.id}`, { action: "version", file: upload }).catch(requestFailed)
        : await postWithAuth<Document>("/api/documents", {
            ...upload, organizationId, title: metadata.title || file.name.slice(0, 180),
            description: metadata.description ?? undefined, expiresOn: metadata.expiresOn ?? undefined,
            documentType: category, attachmentType: link?.type, attachmentId: link?.id
          }).catch(requestFailed);
      if (result.success) onSaved(result.data, mode === "version" ? "Nouvelle version enregistrée." : "Document ajouté.");
      else setError(result.error);
    } catch {
      setError("Enregistrement impossible. Réessayez.");
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }

  return <FinancialDocumentDialog
    title={mode === "create" ? "Ajouter un document" : mode === "edit" ? "Modifier le document" : "Ajouter une version"}
    onClose={onClose} busy={busy}>
    <form className="space-y-4" onSubmit={event => { event.preventDefault(); void save(); }}>
      {mode !== "edit" && <FileUpload label="Fichier du document" selection={file} required disabled={busy}
        onChange={event => setFile(event.target.files?.[0] ?? null)} />}
      {mode === "version" ? <p className="text-sm text-slate-500 dark:text-slate-400">La version précédente restera disponible dans l’historique.</p> : <>
        <label className="block text-sm"><span className="mb-1 block">Titre {mode === "create" && "(facultatif)"}</span>
          <input className="w-full" maxLength={180} required={mode === "edit"} value={title} disabled={busy}
            placeholder={file?.name ?? "Ex. Contrat signé"} onChange={event => setTitle(event.target.value)} />
        </label>
        <label className="block text-sm"><span className="mb-1 block">Description (facultative)</span>
          <textarea className="w-full" maxLength={2000} value={description} disabled={busy}
            onChange={event => setDescription(event.target.value)} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block min-w-0 text-sm"><span className="mb-1 block">Catégorie</span>
            <StandardSelect className="w-full" disabled={busy} value={category}
              onChange={event => setCategory(event.target.value as DocumentType)}>
              {Object.entries(DOCUMENT_CATEGORIES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </StandardSelect>
          </label>
          <div className="min-w-0 text-sm">
            <label htmlFor="document-expiry" className="mb-1 block">Échéance (facultative)</label>
            <DateInput id="document-expiry" className="w-full" value={expiresOn} disabled={busy}
              onChange={event => setExpiresOn(event.target.value)} />
          </div>
        </div>
        <div>
          <label htmlFor="document-association" className="mb-1 block text-sm">Association (facultative)</label>
          <SearchableSelect id="document-association" label="Association" value={association} onChange={setAssociation}
            placeholder="Sans association" disabled={busy} options={[
              { value: "", label: "Sans association" },
              ...associations.map(item => ({ value: `${item.type}:${item.id}`, label: item.label,
                description: [DOCUMENT_ASSOCIATIONS[item.type], item.description].filter(Boolean).join(" · ") }))
            ]} />
        </div>
      </>}
      {error && <p role="alert" className="hh-error text-sm">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="hh-btn hh-btn-outline" disabled={busy} onClick={onClose}>Annuler</button>
        <PendingButton type="submit" pending={busy} disabled={mode !== "edit" && !file}
          className="hh-btn hh-btn-primary">{mode === "edit" ? "Enregistrer" : "Téléverser"}</PendingButton>
      </div>
    </form>
  </FinancialDocumentDialog>;
}
