"use client";

import { useState } from "react";
import type { Notice } from "../lib/notifications/lease-history";
import { patchWithAuth, postWithAuth } from "../lib/api-client";
import { PendingButton } from "./universal-loading-state";
import { requestFailed } from "./request-feedback";

export function LeaseNotices({ leaseId, initial, canRetry = true, invitation }: {
  leaseId?: string; invitation?: { tenantId: string; invitationId: string }; initial: Notice[]; canRetry?: boolean
}) {
  const [notices, setNotices] = useState(initial);
  const [pending, setPending] = useState<string>();
  const [error, setError] = useState("");
  async function retry(notice: Notice) {
    if (pending || !notice.attempt) return;
    setPending(notice.attempt);
    setError("");
    const result = invitation
      ? await postWithAuth<{ notifications: Notice[] }>("/api/tenants/" + invitation.tenantId + "/invite", {
          retry: { invitationId: invitation.invitationId, channel: notice.channel, attempt: notice.attempt }
        }).catch(requestFailed)
      : await patchWithAuth<{ notifications: Notice[] }>("/api/leases/" + leaseId, {
          action: "retry_notification", channel: notice.channel, attempt: notice.attempt, documentId: notice.documentId
        }).catch(requestFailed);
    const next = result.success && result.data.notifications.find(item =>
      item.channel === notice.channel && item.documentId === notice.documentId);
    if (next) setNotices(prev => prev.map(item => item === notice ? next : item));
    else setError(result.success ? "Résultat indisponible. Consultez le bail avant de réessayer." : result.error);
    setPending(undefined);
  }
  return <section className="mt-4 space-y-3 text-sm" aria-live="polite">
    <h3 className="font-semibold">Notifications au locataire</h3>
    {!notices.length && <p>Résultats indisponibles. Vérifiez les communications du bail.</p>}
    {notices.map(item => <div key={(item.documentId ?? "lease") + item.channel}
      className="flex flex-wrap items-center justify-between gap-2">
      <span>{invitation ? "Invitation" : item.documentId ? "Bail signé" : "Confirmation"} · {item.channel === "email" ? "E-mail" : "WhatsApp"}</span>
      <span>{item.status === "sent" ? "Accepté par le prestataire" : item.status === "failed" ? "Échec" : "Non envoyé"}</span>
      {canRetry && item.status === "failed" && item.attempt &&
        <PendingButton pending={pending === item.attempt} disabled={!!pending} className="hh-btn hh-btn-outline hh-btn-sm"
          onClick={() => void retry(item)}>Réessayer</PendingButton>}
    </div>)}
    <p className="text-xs text-slate-500">L’acceptation ne garantit pas la réception. Les envois dépendent des coordonnées, du consentement et des canaux configurés.</p>
    {error && <p role="alert">{error}</p>}
  </section>;
}
