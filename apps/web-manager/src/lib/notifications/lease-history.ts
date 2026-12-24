import { createHash, randomUUID } from "node:crypto";
import type { AuthSession } from "@hhousing/api-contracts";
import { createAuditLogRepositoryFromEnv, getSharedPoolFromEnv } from "@hhousing/data-access";
import type { ChannelDeliveryResult } from "./dispatch";
import type { NotificationChannel } from "./channels";

export type Notice = ChannelDeliveryResult & { documentId?: string; attempt?: string };
const resultKey = "operations.lease.communication_result";

export async function leaseHistory(organizationId: string, leaseId: string) {
  const { rows } = await getSharedPoolFromEnv(process.env).query<{ metadata: Notice }>(
    `select distinct on (metadata->>'documentId', metadata->>'channel') metadata
       from audit_logs where organization_id=$1 and entity_type='lease' and entity_id=$2
       and action_key=$3 order by metadata->>'documentId', metadata->>'channel', created_at desc`,
    [organizationId, leaseId, resultKey]);
  return rows.map(row => row.metadata);
}

export async function recordEvent(session: AuthSession, leaseId: string, actionKey: string,
  metadata: Record<string, unknown>, id = randomUUID().toString()) {
  if (!session.organizationId) throw new Error("ORGANIZATION_REQUIRED");
  return createAuditLogRepositoryFromEnv(process.env).createAuditLog({
    id, organizationId: session.organizationId, entityType: "lease", entityId: leaseId,
    actorMemberId: session.memberships.find(m => m.organizationId === session.organizationId)?.id ?? null,
    actionKey, metadata
  });
}

// The audit primary key serializes competing claims for the same original send or failed attempt.
export async function deliverOnce(session: AuthSession, leaseId: string, channel: NotificationChannel,
  documentId: string | undefined, retry: string | undefined, send: () => Promise<Notice["status"]>): Promise<Notice> {
  const attempt = createHash("sha256").update(JSON.stringify([
    session.organizationId, leaseId, documentId, channel, retry
  ])).digest("hex");
  const notice: Notice = { channel, documentId, status: "skipped" };
  try {
    await recordEvent(session, leaseId, "operations.lease.communication_started",
      { channel, documentId }, "lease_notice_" + attempt);
  } catch {
    // Do not send without a durable claim, including when another worker already won.
    const history = session.organizationId ? await leaseHistory(session.organizationId, leaseId).catch(() => []) : [];
    return history.find(item => item.channel === channel && item.documentId === documentId) ?? notice;
  }
  try { notice.status = await send(); } catch { notice.status = "failed"; }
  if (notice.status === "failed") notice.attempt = attempt;
  await recordEvent(session, leaseId, resultKey, { ...notice }).catch(() => {
    delete notice.attempt;
  });
  return notice;
}
