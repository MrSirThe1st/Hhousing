import type {
  InvoiceRepository,
  OrganizationPropertyUnitRepository,
  TenantLeaseRepository
} from "@hhousing/data-access";
import type { Invoice, Organization, Payment } from "@hhousing/domain";
import { randomUUID } from "crypto";
import { isDeliverableTenantEmail } from "../../api/tenants/tenant-password-reset";
import type { ManagedEmailAttachmentInput } from "../email/resend";
import { sendRawHtmlEmailFromEnv } from "../email/resend";
import { buildReceiptEmailHtml, buildReceiptHtml } from "../receipts/receipt-document";
import { formatReceiptMoney } from "../receipts/receipt-labels";
import {
  buildPaymentReceiptRecord,
  paymentReceiptId,
  type PaymentReceiptRecord
} from "../receipts/receipt-model";
import { getDefaultNotificationChannels } from "./channels";
import { deliverReceiptChannelOnce, type ReceiptNotice } from "./receipt-history";
import {
  buildPaymentConcerningLabel,
  createPaymentConfirmationWhatsAppSenderFromEnv,
  formatPaymentAmountLabel,
  type PaymentConfirmationWhatsAppSender
} from "../whatsapp/payment-confirmation";
import { resolveTenantWhatsAppRecipient } from "../whatsapp/phone";

export interface NotifyPaymentReceiptInput {
  organizationId: string;
  payment: Payment;
  receipt: PaymentReceiptRecord;
  tenant: {
    id: string;
    fullName: string;
    email: string | null;
    phone: string | null;
    whatsappNumber: string | null;
    whatsappOptIn: boolean;
  };
  organization: Organization | null | undefined;
  brandPrimaryColor?: string | null;
  retryFailed?: boolean;
  createMessageId: () => string;
}

export interface NotifyPaymentReceiptDeps {
  sendEmail?: typeof sendRawHtmlEmailFromEnv;
  sendPaymentConfirmationWhatsApp?: PaymentConfirmationWhatsAppSender;
}

function attachmentFromHtml(fileName: string, html: string): ManagedEmailAttachmentInput {
  return {
    fileName,
    mimeType: "text/html",
    fileUrl: `data:text/html;base64,${Buffer.from(html, "utf-8").toString("base64")}`
  };
}

export async function notifyPaymentReceipt(
  input: NotifyPaymentReceiptInput,
  deps: NotifyPaymentReceiptDeps = {}
): Promise<ReceiptNotice[]> {
  if (input.receipt.validity !== "valid") {
    return [];
  }

  const sendEmail = deps.sendEmail ?? sendRawHtmlEmailFromEnv;
  const sendPaymentConfirmationWhatsApp =
    deps.sendPaymentConfirmationWhatsApp ?? createPaymentConfirmationWhatsAppSenderFromEnv();
  const channels = getDefaultNotificationChannels();
  const html = buildReceiptHtml({
    receipt: input.receipt,
    organization: input.organization,
    brandPrimaryColor: input.brandPrimaryColor
  });
  const results: ReceiptNotice[] = [];

  if (channels.includes("email")) {
    const email = isDeliverableTenantEmail(input.tenant.email) ? input.tenant.email.trim() : null;
    results.push(
      await deliverReceiptChannelOnce({
        organizationId: input.organizationId,
        receiptId: input.receipt.id,
        channel: "email",
        retryFailed: Boolean(input.retryFailed),
        send: async () => {
          if (!email) {
            return "skipped";
          }
          await sendEmail({
            to: email,
            subject: `Reçu de paiement ${input.receipt.reference}`,
            html: buildReceiptEmailHtml({
              tenantName: input.tenant.fullName,
              organization: input.organization,
              title: "Reçu de paiement",
              reference: input.receipt.reference,
              amountLabel: formatReceiptMoney(input.receipt.amount, input.receipt.currencyCode),
              detailLabel: `${input.receipt.paymentKindLabel} · ${input.receipt.allocationLabel}`,
              brandPrimaryColor: input.brandPrimaryColor
            }),
            organization: input.organization,
            attachments: [attachmentFromHtml(`recu-${input.receipt.reference}.html`, html)]
          });
          return "sent";
        }
      })
    );
  }

  if (channels.includes("whatsapp")) {
    const whatsappRecipient = resolveTenantWhatsAppRecipient({
      phone: input.tenant.phone,
      whatsappNumber: input.tenant.whatsappNumber,
      whatsappOptIn: input.tenant.whatsappOptIn
    });
    results.push(
      await deliverReceiptChannelOnce({
        organizationId: input.organizationId,
        receiptId: input.receipt.id,
        channel: "whatsapp",
        retryFailed: Boolean(input.retryFailed),
        send: async () => {
          if (!sendPaymentConfirmationWhatsApp || !whatsappRecipient) {
            return "skipped";
          }
          await sendPaymentConfirmationWhatsApp({
            organizationId: input.organizationId,
            tenantId: input.tenant.id,
            to: whatsappRecipient,
            tenantFullName: input.tenant.fullName,
            amountLabel: formatPaymentAmountLabel(input.payment.amount),
            currencyCode: input.payment.currencyCode,
            concerningLabel: buildPaymentConcerningLabel({
              period: input.receipt.invoicePeriod,
              invoiceNumber: input.receipt.invoiceNumber ?? input.receipt.reference
            }),
            referenceLabel: input.receipt.reference,
            createMessageId: input.createMessageId
          });
          return "sent";
        }
      })
    );
  }

  return results;
}

export async function tryNotifyPaymentReceipt(params: {
  payment: Payment;
  invoice?: Invoice | null;
  organizationId: string;
  tenantId: string;
  invoiceRepository: InvoiceRepository;
  tenantRepository: TenantLeaseRepository;
  organizationRepository?: OrganizationPropertyUnitRepository;
  organization?: Organization | null;
  brandPrimaryColor?: string | null;
  retryFailed?: boolean;
  notifyPaymentReceipt?: typeof notifyPaymentReceipt;
  createMessageId?: () => string;
}): Promise<ReceiptNotice[]> {
  if (params.payment.status !== "paid" || !params.payment.paidDate) {
    return [];
  }

  const tenant = await params.tenantRepository.getTenantById(params.tenantId, params.organizationId);
  if (!tenant) {
    return [];
  }

  const application = await params.invoiceRepository.getInvoicePaymentApplicationByPaymentId(
    params.payment.id,
    params.organizationId
  );
  const invoice =
    params.invoice ??
    (application
      ? await params.invoiceRepository.getInvoiceById(application.invoiceId, params.organizationId)
      : null);

  const lease = await params.tenantRepository.getLeaseById(params.payment.leaseId, params.organizationId);
  let propertyName = "Bien";
  let unitLabel = "Logement";
  if (lease && params.organizationRepository) {
    const unit = await params.organizationRepository.getUnitById(lease.unitId, params.organizationId);
    if (unit) {
      unitLabel = unit.unitNumber;
      const property = await params.organizationRepository.getPropertyById(
        unit.propertyId,
        params.organizationId
      );
      if (property) {
        propertyName = property.name;
      }
    }
  }

  const receipt = buildPaymentReceiptRecord({
    payment: params.payment,
    tenantName: tenant.fullName,
    propertyName,
    unitLabel,
    application,
    invoice
  });
  if (!receipt) {
    return [];
  }

  const notify = params.notifyPaymentReceipt ?? notifyPaymentReceipt;
  return notify({
    organizationId: params.organizationId,
    payment: params.payment,
    receipt,
    tenant: {
      id: tenant.id,
      fullName: tenant.fullName,
      email: tenant.email,
      phone: tenant.phone,
      whatsappNumber: tenant.whatsappNumber,
      whatsappOptIn: tenant.whatsappOptIn
    },
    organization: params.organization,
    brandPrimaryColor: params.brandPrimaryColor,
    retryFailed: params.retryFailed,
    createMessageId: params.createMessageId ?? (() => randomUUID())
  });
}

export { paymentReceiptId };
