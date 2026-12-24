"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Tenant } from "@hhousing/domain";
import { patchWithAuth, postWithAuth } from "../lib/api-client";
import type { TenantMobileAccess, TenantMobileNotice } from "../lib/tenant-mobile-access";
import { PendingButton } from "./universal-loading-state";
import { requestFailed } from "./request-feedback";
import StatusBadge from "./status-badge";
import { WhatsAppConsent } from "./whatsapp-consent";

function formatInviteDate(iso: string | null): string {
  if (!iso) {
    return "—";
  }
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? iso : parsed.toLocaleString("fr-FR");
}

function accountLabel(status: TenantMobileAccess["accountStatus"]): string {
  if (status === "activated") return "Compte activé";
  if (status === "pending") return "Activation en attente";
  if (status === "expired") return "Invitation expirée";
  return "Invitation non envoyée";
}

function accountTone(status: TenantMobileAccess["accountStatus"]): "positive" | "pending" | "negative" | "neutral" {
  if (status === "activated") return "positive";
  if (status === "pending") return "pending";
  if (status === "expired") return "negative";
  return "neutral";
}

function noticeLabel(status: TenantMobileNotice["status"]): string {
  if (status === "sent") return "Accepté par le prestataire";
  if (status === "failed") return "Échec";
  if (status === "skipped") return "Non envoyé";
  return "Aucun envoi enregistré";
}

function actionLabel(status: TenantMobileAccess["accountStatus"]): string | null {
  if (status === "none") return "Envoyer une invitation";
  if (status === "pending") return "Renvoyer l'invitation";
  if (status === "expired") return "Renouveler l'invitation";
  return null;
}

export function TenantMobileAccessSection({
  tenant,
  access: initialAccess
}: {
  tenant: Tenant;
  access: TenantMobileAccess;
}) {
  const router = useRouter();
  const [access, setAccess] = useState(initialAccess);
  const [confirmedPhone, setConfirmedPhone] = useState<string>();
  const [pending, setPending] = useState<string>();
  const [error, setError] = useState("");

  useEffect(() => {
    setAccess(initialAccess);
  }, [initialAccess]);

  function mergeNotices(current: TenantMobileNotice[], incoming: TenantMobileNotice[]): TenantMobileNotice[] {
    return current.map((notice) => incoming.find((item) => item.channel === notice.channel) ?? notice);
  }

  async function sendInvitation(): Promise<void> {
    if (pending) return;
    setPending("invite");
    setError("");
    const result = await postWithAuth<{ invitationId: string; expiresAtIso: string; notifications: TenantMobileNotice[] }>(
      `/api/tenants/${tenant.id}/invite`,
      { confirmedPhone }
    ).catch(requestFailed);
    if (!result.success) {
      setError(result.error);
      setPending(undefined);
      return;
    }
    setAccess((current) => ({
      ...current,
      accountStatus: "pending",
      invitationId: result.data.invitationId,
      expiresAtIso: result.data.expiresAtIso,
      invitedAtIso: current.accountStatus === "pending" ? current.invitedAtIso : new Date().toISOString(),
      notices: mergeNotices(current.notices, result.data.notifications.map((notice) => ({ ...notice, origin: "invitation" })))
    }));
    setPending(undefined);
    router.refresh();
  }

  async function retryNotice(notice: TenantMobileNotice): Promise<void> {
    if (pending || !notice.attempt) return;
    setPending(notice.attempt);
    setError("");
    const result = notice.origin === "lease" && notice.leaseId
      ? await patchWithAuth<{ notifications: TenantMobileNotice[] }>(`/api/leases/${notice.leaseId}`, {
          action: "retry_notification",
          channel: notice.channel,
          attempt: notice.attempt
        }).catch(requestFailed)
      : access.invitationId
        ? await postWithAuth<{ notifications: TenantMobileNotice[] }>(`/api/tenants/${tenant.id}/invite`, {
            retry: { invitationId: access.invitationId, channel: notice.channel, attempt: notice.attempt }
          }).catch(requestFailed)
        : { success: false as const, error: "Invitation introuvable." };
    const next = result.success
      ? result.data.notifications.find((item) => item.channel === notice.channel)
      : undefined;
    if (next) {
      setAccess((current) => ({
        ...current,
        notices: current.notices.map((item) => item.channel === notice.channel
          ? { ...next, origin: notice.origin, leaseId: notice.leaseId }
          : item)
      }));
    } else {
      setError(result.success ? "Résultat indisponible. Actualisez la fiche avant de réessayer." : result.error);
    }
    setPending(undefined);
    router.refresh();
  }

  const inviteAction = access.accountStatus === "activated" ? null : actionLabel(access.accountStatus);
  const canRetry = access.accountStatus === "pending";

  return (
    <div className="mt-6 border-t border-slate-200 pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-[0.08em] text-slate-500">Accès à Mon Espace</h2>
        <StatusBadge tone={accountTone(access.accountStatus)}>{accountLabel(access.accountStatus)}</StatusBadge>
      </div>
      <dl className="mt-3 divide-y divide-slate-200 border-y border-slate-200">
        <div className="grid gap-2 px-1 py-3 md:grid-cols-[220px_minmax(0,1fr)]">
          <dt className="text-sm text-slate-500">Statut d’activation</dt>
          <dd className="text-sm font-medium text-[#010a19]">{accountLabel(access.accountStatus)}</dd>
        </div>
        <div className="grid gap-2 px-1 py-3 md:grid-cols-[220px_minmax(0,1fr)]">
          <dt className="text-sm text-slate-500">Dernière invitation</dt>
          <dd className="text-sm font-medium text-[#010a19]">{formatInviteDate(access.invitedAtIso)}</dd>
        </div>
        <div className="grid gap-2 px-1 py-3 md:grid-cols-[220px_minmax(0,1fr)]">
          <dt className="text-sm text-slate-500">Expiration</dt>
          <dd className="text-sm font-medium text-[#010a19]">{formatInviteDate(access.expiresAtIso)}</dd>
        </div>
        {access.notices.map((notice) => (
          <div key={notice.channel} className="grid gap-2 px-1 py-3 md:grid-cols-[220px_minmax(0,1fr)]">
            <dt className="text-sm text-slate-500">{notice.channel === "email" ? "E-mail" : "WhatsApp"}</dt>
            <dd className="flex flex-wrap items-center gap-3 text-sm font-medium text-[#010a19]">
              <span>{noticeLabel(notice.status)}</span>
              {canRetry && notice.status === "failed" && notice.attempt ? (
                <PendingButton
                  pending={pending === notice.attempt}
                  disabled={!!pending}
                  className="hh-btn hh-btn-outline hh-btn-sm"
                  onClick={() => { void retryNotice(notice); }}
                >
                  Réessayer l'envoi
                </PendingButton>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-slate-500">
        L’acceptation par le prestataire ne garantit pas la réception. Les envois dépendent des coordonnées, du consentement et des canaux configurés.
      </p>
      {!access.hasActiveLease && access.accountStatus !== "activated" ? (
        <p className="mt-3 text-sm text-slate-600">Un bail actif est requis pour inviter l’accès à Mon Espace.</p>
      ) : null}
      {access.hasActiveLease && !access.canInvite && access.accountStatus !== "activated" ? (
        <p className="mt-3 text-sm text-slate-600">
          Aucun canal d’invitation n’est disponible pour ce locataire avec les coordonnées, le consentement et la configuration actuels.
        </p>
      ) : null}
      {access.canInvite ? (
        <div className="mt-4 space-y-3">
          <WhatsAppConsent tenant={tenant} value={confirmedPhone} onChange={setConfirmedPhone} />
          {inviteAction ? (
            <PendingButton
              pending={pending === "invite"}
              disabled={!!pending}
              className="hh-btn hh-btn-primary"
              onClick={() => { void sendInvitation(); }}
            >
              {inviteAction}
            </PendingButton>
          ) : null}
        </div>
      ) : access.accountStatus === "activated" ? (
        <p className="mt-4 text-sm font-medium text-[#010a19]">Compte activé</p>
      ) : null}
      {error ? <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
