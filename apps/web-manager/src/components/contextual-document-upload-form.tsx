"use client";

import { StandardSelect } from "@/components/standard-select";

import { requestFailed } from "@/components/request-feedback";
import { PendingButton } from "@/components/universal-loading-state";
import UiIcon from "@/components/ui-icon";
import FileUpload from "./file-upload";
import { useEffect, useState } from "react";
import type { DocumentAttachmentType, DocumentType } from "@hhousing/domain";
import { createSupabaseBrowserClient } from "../lib/supabase/browser";
import { postWithAuth } from "../lib/api-client";

type SessionInfo = {
  organizationId: string;
  userId: string;
};

type ContextualDocumentUploadFormProps = {
  attachmentType: DocumentAttachmentType;
  attachmentId: string;
  defaultDocumentType?: DocumentType;
  onUploaded?: () => void;
};

export default function ContextualDocumentUploadForm({
  attachmentType,
  attachmentId,
  defaultDocumentType = "other",
  onUploaded
}: ContextualDocumentUploadFormProps): React.ReactElement {
  const [sessionInfo, setSessionInfo] = useState<SessionInfo | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [documentType, setDocumentType] = useState<DocumentType>(defaultDocumentType);
  const [signedCopy, setSignedCopy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function init(): Promise<void> {
      const response = await fetch("/api/session", { credentials: "include" });
      if (!response.ok) return;

      const payload = await response.json() as {
        success: boolean;
        data?: { organizationId: string; userId: string };
      };

      if (!payload.success || !payload.data) return;
      setSessionInfo(payload.data);
    }

    void init();
  }, []);

  useEffect(() => {
    setDocumentType(defaultDocumentType);
  }, [defaultDocumentType]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!file || !sessionInfo) return;

    setBusy(true);
    setMessage(null);
    setError(null);

    const supabase = createSupabaseBrowserClient();
    const filePath = `${sessionInfo.organizationId}/${attachmentType}/${attachmentId}/${Date.now()}-${file.name}`;
    const uploadResult = await supabase.storage.from("documents").upload(filePath, file)
      .catch(() => ({ error: { message: "Connexion interrompue pendant l’import." } }));

    if (uploadResult.error) {
      if (uploadResult.error.message.toLowerCase().includes("row-level security policy")) {
        setError("Upload bloqué par Supabase Storage RLS. Ajoutez une policy INSERT pour le bucket 'documents' (rôle authenticated).");
      } else {
        setError(`Erreur de téléchargement: ${uploadResult.error.message}`);
      }
      setBusy(false);
      return;
    }

    const saveResult = await postWithAuth("/api/documents", {
      organizationId: sessionInfo.organizationId,
      fileName: file.name,
      fileUrl: filePath,
      fileSize: file.size,
      mimeType: file.type || "application/octet-stream",
      documentType,
      attachmentType,
      attachmentId,
      signedCopy
    }).catch(requestFailed);

    if (!saveResult.success) {
      setError(saveResult.error);
      setBusy(false);
      return;
    }

    setFile(null);
    setSignedCopy(false);
    setDocumentType(defaultDocumentType);
    setMessage("Document téléchargé.");
    setBusy(false);
    onUploaded?.();
  }

  return (
    <div className="space-y-4">
      {message ? <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-700">{message}</div> : null}
      {error ? <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div> : null}

      <form onSubmit={(event) => { void handleSubmit(event); }} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <FileUpload
            label="Document" selection={file}
            onChange={(event) => { setSignedCopy(false); setFile(event.target.files?.[0] ?? null); }}
            required
          />
          <StandardSelect
            value={documentType}
            onChange={(event) => setDocumentType(event.target.value as DocumentType)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs"
          >
            <option value="other">Autre</option>
            <option value="lease_agreement">Contrat de bail</option>
            <option value="receipt">Reçu</option>
            <option value="notice">Avis</option>
            <option value="id">Pièce d'identité</option>
            <option value="contract">Contrat</option>
          </StandardSelect>
        </div>
        {attachmentType === "lease" && documentType === "lease_agreement" && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={signedCopy} onChange={e => setSignedCopy(e.target.checked)} />
            Bail signé — avertir le locataire dès que le bail est actif
          </label>
        )}
        <PendingButton pending={busy}
          type="submit"
          disabled={busy || !file || !sessionInfo}
          className="hh-btn hh-btn-primary hh-btn-sm"
        >
          <UiIcon name="upload" /> Importer
        </PendingButton>
      </form>
    </div>
  );
}