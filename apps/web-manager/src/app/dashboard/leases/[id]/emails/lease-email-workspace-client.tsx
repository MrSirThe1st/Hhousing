"use client";

import { SearchableMultiSelect } from "@/components/searchable-select";
import { requestFailed } from "@/components/request-feedback";
import { PendingButton } from "@/components/universal-loading-state";
import UiIcon from "@/components/ui-icon";
import { useState } from "react";
import Link from "next/link";
import type { LeaseWithTenantView, NotificationChannelDeliveryStatus } from "@hhousing/api-contracts";
import { WhatsAppConsent } from "@/components/whatsapp-consent";
import type { Document, Tenant } from "@hhousing/domain";
import { patchWithAuth } from "../../../../../lib/api-client";
import { LeaseNotices } from "@/components/lease-notices";
import { formatLeaseDraftDeliveryMessage } from "../../../../../lib/notifications/format-delivery-status";
import ActionToast from "../../../../../components/action-toast";

type LeaseEmailWorkspaceClientProps = {
  id: string;
  tenant: Tenant | null;
  lease: LeaseWithTenantView;
  documents: Document[];
  initialSelectedDocumentIds: string[];
};

export default function LeaseEmailWorkspaceClient({
  id, tenant,
  lease,
  documents,
  initialSelectedDocumentIds
}: LeaseEmailWorkspaceClientProps): React.ReactElement {
  const [selectedDocumentIds, setSelectedDocumentIds] = useState<string[]>(initialSelectedDocumentIds);
  const [sendingDraftEmail, setSendingDraftEmail] = useState(false);
  const [resendingActivationEmail, setResendingActivationEmail] = useState(false);
  const [draftEmailMessage, setDraftEmailMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [confirmedPhone, setConfirmedPhone] = useState<string>();
  const [invitation, setInvitation] = useState<ResendActivationResponse>();
  const canSendDraftEmail = lease.status === "pending" && Boolean(lease.tenantEmail);
  const canResendActivationEmail = lease.status === "active";

  type ResendActivationResponse = {
    invitationId: string;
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
    setInvitation(undefined);
    setError(null);
    setDraftEmailMessage(null);

    const result = await patchWithAuth<ResendActivationResponse>(`/api/leases/${id}`, {
      confirmedPhone,
      action: "resend_activation_email"
    }).catch(requestFailed);

    if (!result.success) {
      setError(result.error);
      setResendingActivationEmail(false);
      return;
    }

    setInvitation(result.data);
    setResendingActivationEmail(false);
  }

  return (
    <div className="workspace-page workspace-workflow">
      <ActionToast
        message={draftEmailMessage}
        tone="success"
        onDismiss={() => {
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
          Les envois partent par email (pièces jointes) et par WhatsApp (lien document) selon les canaux autorisés et le consentement du locataire.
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

          <div className="mt-4 space-y-1">
            <label htmlFor="lease-attachments" className="block text-sm font-medium">Pièces jointes</label>
            <SearchableMultiSelect
              id="lease-attachments"
              label="Pièces jointes"
              placeholder="Sélectionner les documents…"
              emptyMessage="Aucun document correspondant"
              values={selectedDocumentIds}
              onChange={setSelectedDocumentIds}
              disabled={sendingDraftEmail}
              bulkActions
              options={documents.filter((document) => document.mimeType !== "message/rfc822").map((document) => ({
                value: document.id,
                label: document.fileName,
                description: document.attachmentType && document.attachmentId
                  ? `${document.documentType} · ${document.attachmentType} · ${document.attachmentId}`
                  : `${document.documentType} · Bibliothèque générale`
              }))}
            />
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
          <p className="mt-1 text-sm text-gray-600">Envoi par e-mail et par WhatsApp selon les coordonnées disponibles et le consentement du locataire.</p>

          {lease.status !== "active" ? (
            <p className="mt-3 rounded-lg border border-amber-100 bg-amber-50 px-3 py-2 text-sm text-amber-700">
              Le renvoi d'activation est disponible uniquement pour un bail actif.
            </p>
          ) : null}

          {tenant && <WhatsAppConsent tenant={tenant} value={confirmedPhone} onChange={setConfirmedPhone} />}
          {invitation && <LeaseNotices key={invitation.invitationId} initial={invitation.notifications}
            invitation={{ tenantId: lease.tenantId, invitationId: invitation.invitationId }} />}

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

        </section>
      </div>


      {error ? <p className="mt-6 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
