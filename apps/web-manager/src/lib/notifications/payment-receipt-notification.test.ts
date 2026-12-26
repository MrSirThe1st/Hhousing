import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Payment } from "@hhousing/domain";
import { buildPaymentReceiptRecord } from "../receipts/receipt-model";

const { deliverReceiptChannelOnceMock, sendRawHtmlEmailFromEnvMock } = vi.hoisted(() => ({
  deliverReceiptChannelOnceMock: vi.fn(),
  sendRawHtmlEmailFromEnvMock: vi.fn()
}));

vi.mock("./receipt-history", () => ({
  deliverReceiptChannelOnce: deliverReceiptChannelOnceMock
}));

vi.mock("../email/resend", () => ({
  sendRawHtmlEmailFromEnv: sendRawHtmlEmailFromEnvMock
}));

vi.mock("../whatsapp/payment-confirmation", () => ({
  createPaymentConfirmationWhatsAppSenderFromEnv: vi.fn(() => undefined),
  formatPaymentAmountLabel: (amount: number) => amount.toFixed(2),
  buildPaymentConcerningLabel: () => "Avril 2026"
}));

vi.mock("./channels", () => ({
  getDefaultNotificationChannels: () => ["email"]
}));

import { notifyPaymentReceipt } from "./payment-receipt-notification";

const payment: Payment = {
  id: "pay_1",
  organizationId: "org-1",
  leaseId: "lease-1",
  tenantId: "tenant-1",
  amount: 40,
  currencyCode: "USD",
  dueDate: "2026-04-05",
  paidDate: "2026-04-06",
  status: "paid",
  note: null,
  paymentKind: "rent",
  billingFrequency: "monthly",
  sourceLeaseChargeTemplateId: null,
  isInitialCharge: false,
  chargePeriod: "2026-04",
  paymentMethod: "cash",
  createdAtIso: "2026-04-01T00:00:00.000Z"
};

describe("notifyPaymentReceipt", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    deliverReceiptChannelOnceMock.mockImplementation(async (input: { channel: string; send: () => Promise<string> }) => ({
      channel: input.channel,
      status: await input.send()
    }));
    sendRawHtmlEmailFromEnvMock.mockResolvedValue(undefined);
  });

  it("sends a receipt for a partial confirmed payment", async () => {
    const receipt = buildPaymentReceiptRecord({
      payment,
      tenantName: "Jean Dupont",
      propertyName: "Résidence Horizon",
      unitLabel: "A-12",
      application: null,
      invoice: null
    });
    expect(receipt).not.toBeNull();

    await notifyPaymentReceipt({
      organizationId: "org-1",
      payment,
      receipt: receipt!,
      tenant: {
        id: "tenant-1",
        fullName: "Jean Dupont",
        email: "jean@example.com",
        phone: null,
        whatsappNumber: null,
        whatsappOptIn: false
      },
      organization: null,
      createMessageId: () => "msg-1"
    }, { sendEmail: sendRawHtmlEmailFromEnvMock });

    expect(sendRawHtmlEmailFromEnvMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "jean@example.com",
        subject: `Reçu de paiement ${receipt!.reference}`
      })
    );
  });

  it("does not send a cancelled receipt", async () => {
    const receipt = buildPaymentReceiptRecord({
      payment: { ...payment, status: "cancelled" },
      tenantName: "Jean Dupont",
      propertyName: "Résidence Horizon",
      unitLabel: "A-12",
      application: null,
      invoice: null
    });

    const results = await notifyPaymentReceipt({
      organizationId: "org-1",
      payment: { ...payment, status: "cancelled" },
      receipt: receipt!,
      tenant: {
        id: "tenant-1",
        fullName: "Jean Dupont",
        email: "jean@example.com",
        phone: null,
        whatsappNumber: null,
        whatsappOptIn: false
      },
      organization: null,
      createMessageId: () => "msg-1"
    });

    expect(results).toEqual([]);
    expect(sendRawHtmlEmailFromEnvMock).not.toHaveBeenCalled();
  });
});
