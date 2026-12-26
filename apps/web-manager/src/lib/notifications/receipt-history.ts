import { createHash, randomUUID } from "node:crypto";
import { createAuditLogRepositoryFromEnv, getSharedPoolFromEnv } from "@hhousing/data-access";
import type { ChannelDeliveryResult } from "./dispatch";
import type { NotificationChannel } from "./channels";

export type ReceiptNotice = ChannelDeliveryResult & { receiptId?: string; attempt?: string };

const RESULT_KEY = "finance.receipt.communication_result";
const STARTED_KEY = "finance.receipt.communication_started";

export async function receiptHistory(
  organizationId: string,
  receiptId: string
): Promise<ReceiptNotice[]> {
  const { rows } = await getSharedPoolFromEnv(process.env).query<{ metadata: ReceiptNotice }>(
    `select distinct on (metadata->>'channel') metadata
       from audit_logs
      where organization_id = $1
        and entity_type = 'receipt'
        and entity_id = $2
        and action_key = $3
      order by metadata->>'channel', created_at desc`,
    [organizationId, receiptId, RESULT_KEY]
  );
  return rows.map((row) => row.metadata);
}

async function recordReceiptEvent(
  organizationId: string,
  receiptId: string,
  actionKey: string,
  metadata: Record<string, unknown>,
  id: string = randomUUID()
): Promise<void> {
  await createAuditLogRepositoryFromEnv(process.env).createAuditLog({
    id,
    organizationId,
    actorMemberId: null,
    actionKey,
    entityType: "receipt",
    entityId: receiptId,
    metadata
  });
}

export async function deliverReceiptChannelOnce(input: {
  organizationId: string;
  receiptId: string;
  channel: NotificationChannel;
  retryFailed: boolean;
  send: () => Promise<ReceiptNotice["status"]>;
}): Promise<ReceiptNotice> {
  const history = await receiptHistory(input.organizationId, input.receiptId).catch(() => []);
  const previous = history.find((item) => item.channel === input.channel);
  if (previous?.status === "sent") {
    return previous;
  }
  if (previous?.status === "failed" && !input.retryFailed) {
    return previous;
  }
  if (previous?.status === "skipped" && !input.retryFailed) {
    return previous;
  }

  const attempt = createHash("sha256")
    .update(JSON.stringify([input.organizationId, input.receiptId, input.channel, previous?.attempt ?? "initial"]))
    .digest("hex");
  const notice: ReceiptNotice = { channel: input.channel, receiptId: input.receiptId, status: "skipped" };

  try {
    await recordReceiptEvent(
      input.organizationId,
      input.receiptId,
      STARTED_KEY,
      { channel: input.channel, receiptId: input.receiptId },
      `receipt_notice_${attempt}`
    );
  } catch {
    const latest = await receiptHistory(input.organizationId, input.receiptId).catch(() => []);
    return latest.find((item) => item.channel === input.channel) ?? notice;
  }

  try {
    notice.status = await input.send();
  } catch (error) {
    notice.status = "failed";
    notice.error = error instanceof Error ? error.message : "NOTIFICATION_SEND_FAILED";
  }
  if (notice.status === "failed") {
    notice.attempt = attempt;
  }

  await recordReceiptEvent(input.organizationId, input.receiptId, RESULT_KEY, { ...notice }).catch(() => {
    delete notice.attempt;
  });
  return notice;
}
