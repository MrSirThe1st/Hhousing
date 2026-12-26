import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Invoice } from "@hhousing/domain";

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
  getDefaultNotificationChannels: () => ["email", "whatsapp"]
}));

import { notifyPaidInvoice } from "./paid-invoice-notification";

const invoice: Invoice = {
  id: "inv-1",
  organizationId: "org-1",
  leaseId: "lease-1",
  tenantId: "tenant-1",
  propertyId: "property-1",
  unitId: "unit-1",
  invoiceYear: 2026,
  invoiceSequence: 12,
  invoiceNumber: "FAC-2026-00012",
  invoiceType: "monthly",
  period: "2026-04",
  issueDate: "2026-04-01",
  dueDate: "2026-04-10",
  currencyCode: "CDF",
  totalAmount: 500,
  amountPaid: 500,
  status: "paid",
  paidAt: "2026-04-05",
  emailStatus: "not_sent",
  emailSentCount: 0,
  lastEmailedAtIso: null,
  lastEmailError: null,
  voidReason: null,
  voidedAtIso: null,
  sourcePaymentId: "payment-1",
  createdAtIso: "2026-04-01T00:00:00.000Z"
};

describe("notifyPaidInvoice", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    deliverReceiptChannelOnceMock.mockImplementation(async (input: { channel: string; send: () => Promise<string> }) => ({
      channel: input.channel,
      status: await input.send()
    }));
    sendRawHtmlEmailFromEnvMock.mockResolvedValue(undefined);
  });

  it("sends the settled-period quittance without creating a financial entry", async () => {
    const sendPaymentConfirmationWhatsApp = vi.fn().mockResolvedValue(undefined);

    await notifyPaidInvoice(
      {
        organizationId: "org-1",
        paymentId: "payment-1",
        paymentAmount: 500,
        invoice,
        tenant: {
          id: "tenant-1",
          fullName: "Jean Dupont",
          email: "jean@example.com",
          phone: "+243700000000",
          whatsappNumber: null,
          whatsappOptIn: true
        },
        organization: null,
        createMessageId: () => "msg-1"
      },
      {
        sendEmail: sendRawHtmlEmailFromEnvMock,
        sendPaymentConfirmationWhatsApp
      }
    );

    expect(sendRawHtmlEmailFromEnvMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "jean@example.com",
        subject: "Quittance de loyer QUI-FAC-2026-00012"
      })
    );
    expect(sendPaymentConfirmationWhatsApp).toHaveBeenCalled();
  });

  it("does not resend a channel that already succeeded", async () => {
    deliverReceiptChannelOnceMock.mockImplementation(async (input: { channel: string }) => ({
      channel: input.channel,
      status: "sent"
    }));

    await notifyPaidInvoice(
      {
        organizationId: "org-1",
        paymentId: "payment-1",
        paymentAmount: 500,
        invoice,
        tenant: {
          id: "tenant-1",
          fullName: "Jean Dupont",
          email: "jean@example.com",
          phone: "+243700000000",
          whatsappNumber: null,
          whatsappOptIn: true
        },
        organization: null,
        createMessageId: () => "msg-1",
        retryFailed: true
      },
      {
        sendEmail: sendRawHtmlEmailFromEnvMock,
        sendPaymentConfirmationWhatsApp: vi.fn()
      }
    );

    expect(sendRawHtmlEmailFromEnvMock).not.toHaveBeenCalled();
  });
});
