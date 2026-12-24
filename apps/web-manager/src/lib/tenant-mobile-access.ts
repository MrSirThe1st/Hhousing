import type { Tenant } from "@hhousing/domain";
import { isDeliverableTenantEmail } from "../api/tenants/tenant-password-reset";
import {
  getDefaultNotificationChannels,
  isEmailChannelEnabled,
  isWhatsAppChannelEnabled,
  type NotificationChannel
} from "./notifications/channels";
import { resolveTenantWhatsAppRecipient } from "./whatsapp/phone";

export type TenantMobileAccountStatus = "activated" | "pending" | "expired" | "none";

export type TenantMobileNotice = {
  channel: NotificationChannel;
  status: "sent" | "skipped" | "failed" | "unrecorded";
  attempt?: string;
  origin?: "invitation" | "lease";
  leaseId?: string;
};

export type TenantMobileAccess = {
  accountStatus: TenantMobileAccountStatus;
  invitationId: string | null;
  invitedAtIso: string | null;
  expiresAtIso: string | null;
  hasActiveLease: boolean;
  canInvite: boolean;
  emailChannelReady: boolean;
  whatsappChannelReady: boolean;
  notices: TenantMobileNotice[];
};

export type TenantMobileAuditEvent = {
  recordedAtIso: string;
  notices: TenantMobileNotice[];
};

const CHANNELS: NotificationChannel[] = ["email", "whatsapp"];

export function emptyTenantMobileNotices(): TenantMobileNotice[] {
  return CHANNELS.map((channel) => ({ channel, status: "unrecorded" }));
}

export function resolveTenantInviteEligibility(
  tenant: Pick<Tenant, "authUserId" | "email" | "phone" | "whatsappNumber" | "whatsappOptIn">,
  hasActiveLease: boolean,
  channels: NotificationChannel[] = getDefaultNotificationChannels()
): Pick<TenantMobileAccess, "canInvite" | "emailChannelReady" | "whatsappChannelReady"> {
  const emailChannelReady = isEmailChannelEnabled(channels) && isDeliverableTenantEmail(tenant.email);
  const whatsappChannelReady = isWhatsAppChannelEnabled(channels) && resolveTenantWhatsAppRecipient(tenant) !== null;
  return {
    emailChannelReady,
    whatsappChannelReady,
    canInvite: !tenant.authUserId && hasActiveLease && (emailChannelReady || whatsappChannelReady)
  };
}

function readNotice(value: unknown, extras: Partial<TenantMobileNotice> = {}): TenantMobileNotice | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  const record = value as Record<string, unknown>;
  if (record.channel !== "email" && record.channel !== "whatsapp") {
    return null;
  }
  if (record.status !== "sent" && record.status !== "skipped" && record.status !== "failed") {
    return null;
  }
  return {
    channel: record.channel,
    status: record.status,
    ...(typeof record.attempt === "string" ? { attempt: record.attempt } : {}),
    ...extras
  };
}

export function mergeTenantMobileNotices(events: TenantMobileAuditEvent[]): TenantMobileNotice[] {
  const latest = new Map<NotificationChannel, TenantMobileNotice>();
  for (const event of [...events].sort((left, right) => left.recordedAtIso.localeCompare(right.recordedAtIso))) {
    for (const notice of event.notices) {
      latest.set(notice.channel, notice);
    }
  }
  return CHANNELS.map((channel) => latest.get(channel) ?? { channel, status: "unrecorded" });
}

export function invitationAuditNotices(metadata: unknown): TenantMobileNotice[] {
  if (!metadata || typeof metadata !== "object") {
    return [];
  }
  const notifications = (metadata as { notifications?: unknown }).notifications;
  if (!Array.isArray(notifications)) {
    return [];
  }
  return notifications.flatMap((item) => {
    const notice = readNotice(item, { origin: "invitation" });
    return notice ? [notice] : [];
  });
}

export function leaseActivationNotice(metadata: unknown, leaseId: string): TenantMobileNotice | null {
  if (!metadata || typeof metadata !== "object") {
    return null;
  }
  const record = metadata as { documentId?: unknown };
  if (record.documentId) {
    return null;
  }
  return readNotice(metadata, { origin: "lease", leaseId });
}
