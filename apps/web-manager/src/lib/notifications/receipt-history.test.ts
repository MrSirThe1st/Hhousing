import { beforeEach, describe, expect, it, vi } from "vitest";

const f = vi.hoisted(() => ({
  query: vi.fn(),
  createAuditLog: vi.fn()
}));

vi.mock("@hhousing/data-access", () => ({
  getSharedPoolFromEnv: () => f,
  createAuditLogRepositoryFromEnv: () => f
}));

import { deliverReceiptChannelOnce } from "./receipt-history";

describe("deliverReceiptChannelOnce", () => {
  const ids = new Set<string>();
  const history = new Map<string, { metadata: Record<string, unknown> }>();

  beforeEach(() => {
    vi.clearAllMocks();
    ids.clear();
    history.clear();
    f.createAuditLog.mockImplementation(async (input: { id: string; actionKey: string; metadata: Record<string, unknown> }) => {
      if (ids.has(input.id)) {
        throw new Error("duplicate");
      }
      ids.add(input.id);
      if (input.actionKey.endsWith("_result") && typeof input.metadata.channel === "string") {
        history.set(input.metadata.channel, { metadata: input.metadata });
      }
      return input;
    });
    f.query.mockImplementation(async () => ({ rows: [...history.values()] }));
  });

  it("skips a channel that already succeeded and retries only a failed channel", async () => {
    const sendEmail = vi.fn().mockResolvedValue("sent");
    const sendWhatsApp = vi
      .fn()
      .mockRejectedValueOnce(new Error("provider error"))
      .mockResolvedValueOnce("sent");

    const firstEmail = await deliverReceiptChannelOnce({
      organizationId: "org-1",
      receiptId: "payment:pay_1",
      channel: "email",
      retryFailed: false,
      send: sendEmail
    });
    const firstWhatsApp = await deliverReceiptChannelOnce({
      organizationId: "org-1",
      receiptId: "payment:pay_1",
      channel: "whatsapp",
      retryFailed: false,
      send: sendWhatsApp
    });

    expect(firstEmail.status).toBe("sent");
    expect(firstWhatsApp.status).toBe("failed");

    const replayEmail = await deliverReceiptChannelOnce({
      organizationId: "org-1",
      receiptId: "payment:pay_1",
      channel: "email",
      retryFailed: true,
      send: sendEmail
    });
    const retryWhatsApp = await deliverReceiptChannelOnce({
      organizationId: "org-1",
      receiptId: "payment:pay_1",
      channel: "whatsapp",
      retryFailed: true,
      send: sendWhatsApp
    });

    expect(replayEmail.status).toBe("sent");
    expect(retryWhatsApp.status).toBe("sent");
    expect(sendEmail).toHaveBeenCalledOnce();
    expect(sendWhatsApp).toHaveBeenCalledTimes(2);
  });
});
