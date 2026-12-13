import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { processWhatsAppWebhookPayloadMock, verifyWhatsAppAppSecretSignatureMock } = vi.hoisted(() => ({
  processWhatsAppWebhookPayloadMock: vi.fn(),
  verifyWhatsAppAppSecretSignatureMock: vi.fn()
}));

vi.mock("../../../../lib/whatsapp/webhook", () => ({
  verifyWhatsAppWebhookRequest: vi.fn((input: {
    mode: string | null;
    verifyToken: string | null;
    challenge: string | null;
    expectedVerifyToken: string | undefined;
  }) => {
    if (!input.expectedVerifyToken) {
      return { success: false, reason: "missing_config" };
    }
    if (input.mode !== "subscribe" || input.verifyToken !== input.expectedVerifyToken || !input.challenge) {
      return { success: false, reason: "invalid_token" };
    }
    return { success: true, challenge: input.challenge };
  }),
  verifyWhatsAppAppSecretSignature: verifyWhatsAppAppSecretSignatureMock,
  processWhatsAppWebhookPayload: processWhatsAppWebhookPayloadMock
}));

vi.mock("@hhousing/data-access", () => ({
  createWhatsAppMessageRepositoryFromEnv: () => ({})
}));

import { GET, POST } from "./route";

describe("/api/webhooks/whatsapp", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = "test-verify-token";
    process.env.WHATSAPP_APP_SECRET = "app-secret";
    verifyWhatsAppAppSecretSignatureMock.mockReturnValue(true);
    processWhatsAppWebhookPayloadMock.mockResolvedValue({
      processedStatuses: 0,
      templateStatusEvents: []
    });
  });

  it("returns the hub challenge during Meta verification", async () => {
    const response = await GET(
      new Request(
        "http://localhost/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=test-verify-token&hub.challenge=1234567890"
      )
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("1234567890");
  });

  it("rejects invalid verify tokens", async () => {
    const response = await GET(
      new Request(
        "http://localhost/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=1234567890"
      )
    );

    expect(response.status).toBe(403);
  });

  it("rejects unsigned POST callbacks", async () => {
    verifyWhatsAppAppSecretSignatureMock.mockReturnValue(false);

    const response = await POST(
      new Request("http://localhost/api/webhooks/whatsapp", {
        method: "POST",
        body: JSON.stringify({ object: "whatsapp_business_account" })
      })
    );

    expect(response.status).toBe(401);
    expect(processWhatsAppWebhookPayloadMock).not.toHaveBeenCalled();
  });

  it("processes signed POST callbacks", async () => {
    const rawBody = JSON.stringify({ object: "whatsapp_business_account", entry: [] });
    const digest = createHmac("sha256", "app-secret").update(rawBody, "utf8").digest("hex");

    const response = await POST(
      new Request("http://localhost/api/webhooks/whatsapp", {
        method: "POST",
        headers: { "x-hub-signature-256": `sha256=${digest}` },
        body: rawBody
      })
    );

    expect(response.status).toBe(200);
    expect(processWhatsAppWebhookPayloadMock).toHaveBeenCalled();
  });
});
