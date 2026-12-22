"use client";

import { requestFailed } from "@/components/request-feedback";
import { PendingButton } from "@/components/universal-loading-state";
import UiIcon from "@/components/ui-icon";
import { useMemo, useState } from "react";
import Link from "next/link";
import type { LeaseWithTenantView, NotificationChannelDeliveryStatus } from "@hhousing/api-contracts";
import type { Document } from "@hhousing/domain";
import { patchWithAuth } from "../../../../../lib/api-client";
import { formatInvitationDeliveryMessage, formatLeaseDraftDeliveryMessage } from "../../../../../lib/notifications/format-delivery-status";
import ActionToast from "../../../../../components/action-toast";

type LeaseEmailWorkspaceClientProps = {
  id: string;
  lease: LeaseWithTenantView;
  documents: Document[];
  initialSelectedDocumentIds: string[];
};

export default function LeaseEmailWorkspaceClient({
  id,
  lease,
  documents,
  initialSelectedDocumentIds
}: LeaseEmailWorkspaceClientProps): React.ReactElement {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedDocumentIds, setSelectedDocumentIds] = useState<string[]>(initialSelectedDocumentIds);
  const [sendingDraftEmail, setSendingDraftEmail] = useState(false);
  const [resendingActivationEmail, setResendingActivationEmail] = useState(false);
  const [draftEmailMessage, setDraftEmailMessage] = useState<string | null>(null);
  const [activationEmailMessage, setActivationEmailMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sendableDocuments = useMemo(
    () => documents.filter((document) => document.mimeType !== "message/rfc822"),
    [documents]
  );

  const filteredDocuments = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (query.length === 0) {
      return sendableDocuments;
    }

    return sendableDocuments.filter((document) => {
      const attachmentLabel = document.attachmentType && document.attachmentId
        ? `${document.attachmentType} ${document.attachmentId}`
        : "";

      return (
        document.fileName.toLowerCase().includes(query)
        || attachmentLabel.toLowerCase().includes(query)
        || document.documentType.toLowerCase().includes(query)
      );
    });
  }, [searchTerm, sendableDocuments]);

  const canSendDraftEmail = lease.status === "pending" && Boolean(lease.tenantEmail);
  const canResendActivationEmail = lease.status === "active" && Boolean(lease.tenantEmail);

  type ResendActivationResponse = {
    lease: LeaseWithTenantView;
    notifications: NotificationChannelDeliveryStatus[];
  };

  type SendDraftEmailResponse = {
    lease: LeaseWithTenantView;
    notifications: NotificationChannelDeliveryStatus[];
  };

  async function handleSendDraftEmail(): Promise<void> {
    setSendingDraftEmail(true);
    setError(null);
    setDraftEmailMessage(null);
    setActivationEmailMessage(null);

    const result = await patchWithAuth<SendDraftEmailResponse>(`/api/leases/${id}`, {
      action: "send_draft_email",
      documentIds: selectedDocumentIds
    }).catch(requestFailed);

    if (!result.success) {
      setError(result.error);
      setSendingDraftEmail(false);
      return;
    }

    setDraftEmailMessage(formatLeaseDraftDeliveryMessage(result.data.notifications));
    setSendingDraftEmail(false);
  }

  async function handleResendActivationEmail(): Promise<void> {
    setResendingActivationEmail(true);
    setError(null);
    setDraftEmailMessage(null);
    setActivationEmailMessage(null);

    const result = await patchWithAuth<ResendActivationResponse>(`/api/leases/${id}`, {
      action: "resend_activation_email"
    }).catch(requestFailed);

    if (!result.success) {
      setError(result.error);
      setResendingActivationEmail(false);
      return;
    }

    setActivationEmailMessage(formatInvitationDeliveryMessage(result.data.notifications));
    setResendingActivationEmail(false);
  }

  function toggleDocument(documentId: string): void {
    setSelectedDocumentIds((previous) => (
      previous.includes(documentId)
        ? previous.filter((value) => value !== documentId)
        : [...previous, documentId]
    ));
  }

  function selectAllVisible(): void {
    const visibleIds = filteredDocuments.map((document) => document.id);
    setSelectedDocumentIds((previous) => {
      const merged = new Set([...previous, ...visibleIds]);
      return [...merged];
    });
  }

  function clearSelection(): void {
    setSelectedDocumentIds([]);
  }

  return (
    <div className="workspace-page workspace-workflow">
      <ActionToast
        message={activationEmailMessage ?? draftEmailMessage}
        tone="success"
        onDismiss={() => {
          setActivationEmailMessage(null);
          setDraftEmailMessage(null);
        }}
      />
      <ActionToast
        message={error}
        tone="error"
        onDismiss={() => setError(null)}
      />
      <div className="mb-6">
        <Link href={`/dashboard/leases/${id}`} className="hh-btn hh-btn-ghost hh-btn-back">
          <UiIcon name="arrow-left" /> Retour au bail
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-[#010a19]">Communications du bail</h1>
        <p className="mt-1 text-sm text-gray-600">
          {lease.tenantFullName} · {lease.tenantEmail ?? "Aucun e-mail locataire"}
        </p>
        <p className="mt-1 text-sm text-gray-500">
          Les envois partent par email (pièces jointes) et par WhatsApp (lien document) lorsque le numéro du locataire est disponible.
        </p>
      </div>

      <div className="workspace-columns">
        <section className="hh-card">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#010a19]">Envoyer le brouillon</h2>
              <p className="mt-1 text-sm text-gray-600">Sélectionnez les documents à joindre à l'email et à partager via WhatsApp.</p>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
              {selectedDocumentIds.length} sélectionné(s)
            </span>
          </div>

          {lease.status !== "pending" ? (
            <p className="mt-3 rounded-lg border border-amber-100 bg-amber-50 px-3 py-2 text-sm text-amber-700">
              L'envoi du brouillon est disponible uniquement pour un bail en attente.
            </p>
          ) : null}

          {!lease.tenantEmail ? (
            <p className="mt-3 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">
              Ajoutez un e-mail locataire avant l'envoi.
            </p>
          ) : null}

          <div className="mt-4 flex flex-wrap gap-2">
            <input
              type="search" aria-label="Filtrer les documents"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Filtrer les documents..."
              className="min-w-64 flex-1 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm"
            />
            <button type="button" onClick={selectAllVisible} className="hh-btn hh-btn-outline">
              Tout sélectionner (visible)
            </button>
            <button type="button" onClick={clearSelection} className="hh-btn hh-btn-outline">
              Vider
            </button>
          </div>

          <div className="mt-4 max-h-[28rem] overflow-auto rounded-lg border border-gray-200">
            {filteredDocuments.length === 0 ? (
              <p className="px-4 py-6 text-sm text-gray-500">Aucun document correspondant.</p>
            ) : (
              <ul className="divide-y divide-gray-200">
                {filteredDocuments.map((document) => (
                  <li key={document.id} className="px-4 py-3">
                    <label className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={selectedDocumentIds.includes(document.id)}
                        onChange={() => toggleDocument(document.id)}
                        className="mt-0.5 h-4 w-4 rounded border-gray-300"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#010a19]">{document.fileName}</p>
                        <p className="mt-1 text-xs text-gray-500">
                          {document.documentType} · {document.attachmentType && document.attachmentId ? `${document.attachmentType} · ${document.attachmentId}` : "Bibliothèque générale"}
                        </p>
                      </div>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-4 flex items-center justify-end">
            <PendingButton pending={sendingDraftEmail}
              type="button"
              onClick={handleSendDraftEmail}
              disabled={sendingDraftEmail || !canSendDraftEmail || selectedDocumentIds.length === 0}
              className="hh-btn hh-btn-primary"
            >
              Envoyer l'email du brouillon
            </PendingButton>
          </div>

          {draftEmailMessage ? <p className="mt-3 rounded-lg border border-green-100 bg-green-50 px-3 py-2 text-sm text-green-700">{draftEmailMessage}</p> : null}
        </section>

        <section className="hh-card">
          <h2 className="text-base font-semibold text-[#010a19]">Renvoyer l'invitation d'activation</h2>
          <p className="mt-1 text-sm text-gray-600">Envoie l'email et WhatsApp si le numéro du locataire est renseigné.</p>

          {lease.status !== "active" ? (
            <p className="mt-3 rounded-lg border border-amber-100 bg-amber-50 px-3 py-2 text-sm text-amber-700">
              Le renvoi d'activation est disponible uniquement pour un bail actif.
            </p>
          ) : null}

          {!lease.tenantEmail ? (
            <p className="mt-3 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">
              Ajoutez un e-mail locataire avant le renvoi.
            </p>
          ) : null}

          <div className="mt-4 flex items-center justify-end">
            <PendingButton pending={resendingActivationEmail}
              type="button"
              onClick={handleResendActivationEmail}
              disabled={resendingActivationEmail || !canResendActivationEmail}
              className="hh-btn hh-btn-outline"
            >
              Renvoyer l'invitation
            </PendingButton>
          </div>

          {activationEmailMessage ? <p className="mt-3 rounded-lg border border-green-100 bg-green-50 px-3 py-2 text-sm text-green-700">{activationEmailMessage}</p> : null}
        </section>
      </div>


      {error ? <p className="mt-6 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
