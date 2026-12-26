import type { NotificationChannelDeliveryStatus } from "@hhousing/api-contracts";
import type {
  InvoiceRepository,
  OrganizationPropertyUnitRepository,
  TenantLeaseRepository
} from "@hhousing/data-access";
import type { Invoice, InvoicePaymentApplication, Organization } from "@hhousing/domain";
import { randomUUID } from "crypto";
import { isDeliverableTenantEmail } from "../../api/tenants/tenant-password-reset";
import type { ManagedEmailAttachmentInput } from "../email/resend";
import { sendRawHtmlEmailFromEnv } from "../email/resend";
import { buildQuittanceHtml, buildReceiptEmailHtml } from "../receipts/receipt-document";
import { formatReceiptMoney } from "../receipts/receipt-labels";
import { buildQuittanceRecord, quittanceId } from "../receipts/receipt-model";
import { getDefaultNotificationChannels } from "./channels";
import { deliverReceiptChannelOnce } from "./receipt-history";
import {
  buildPaymentConcerningLabel,
  createPaymentConfirmationWhatsAppSenderFromEnv,
  formatPaymentAmountLabel,
  type PaymentConfirmationWhatsAppSender
} from "../whatsapp/payment-confirmation";
import { resolveTenantWhatsAppRecipient } from "../whatsapp/phone";

export interface BuildPaidInvoiceEmailInput {
  invoice: Invoice;
  tenantName: string;
  tenantEmail: string;
  organization: Organization | null | undefined;
  brandPrimaryColor?: string | null;
  applications?: readonly InvoicePaymentApplication[];
  propertyName?: string;
  unitLabel?: string;
}

export function buildPaidInvoiceEmailPayload(input: BuildPaidInvoiceEmailInput): {
  subject: string;
  html: string;
  attachments: ManagedEmailAttachmentInput[];
} {
  const brandPrimaryColor = input.brandPrimaryColor ?? null;
  const quittance = buildQuittanceRecord({
    invoice: input.invoice,
    tenantName: input.tenantName,
    propertyName: input.propertyName ?? "Bien",
    unitLabel: input.unitLabel ?? "Logement",
    applications: input.applications ?? []
  });
  const documentHtml = quittance
    ? buildQuittanceHtml({
        receipt: quittance,
        organization: input.organization,
        brandPrimaryColor
      })
    : "";
  const attachmentContentBase64 = Buffer.from(documentHtml, "utf-8").toString("base64");
  const reference = quittance?.reference ?? `QUI-${input.invoice.invoiceNumber}`;

  return {
    subject: `Quittance de loyer ${reference}`,
    html: buildReceiptEmailHtml({
      tenantName: input.tenantName,
      organization: input.organization,
      title: "Quittance de loyer",
      reference,
      amountLabel: formatReceiptMoney(input.invoice.totalAmount, input.invoice.currencyCode),
      detailLabel: input.invoice.period ?? "Facture ponctuelle",
      brandPrimaryColor
    }),
    attachments: [
      {
        fileName: `quittance-${input.invoice.invoiceNumber}.html`,
        mimeType: "text/html",
        fileUrl: `data:text/html;base64,${attachmentContentBase64}`
      }
    ]
  };
}

export interface NotifyPaidInvoiceInput {
  organizationId: string;
  paymentId: string;
  paymentAmount: number;
  invoice: Invoice;
  tenant: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    whatsappNumber: string | null;
    whatsappOptIn: boolean;
  };
  organization: Organization | null | undefined;
  createMessageId: () => string;
  applications?: readonly InvoicePaymentApplication[];
  propertyName?: string;
  unitLabel?: string;
  retryFailed?: boolean;
}

export interface NotifyPaidInvoiceDeps {
  sendEmail?: typeof sendRawHtmlEmailFromEnv;
  sendPaymentConfirmationWhatsApp?: PaymentConfirmationWhatsAppSender;
}

export async function notifyPaidInvoice(
  input: NotifyPaidInvoiceInput,
  deps: NotifyPaidInvoiceDeps = {}
): Promise<NotificationChannelDeliveryStatus[]> {
  const sendEmail = deps.sendEmail ?? sendRawHtmlEmailFromEnv;
  const sendPaymentConfirmationWhatsApp =
    deps.sendPaymentConfirmationWhatsApp ?? createPaymentConfirmationWhatsAppSenderFromEnv();

  let brandPrimaryColor: string | null = null;
  if (input.organization?.brandId) {
    try {
      const { createBrandResellerRepositoryFromEnv } = await import("@hhousing/data-access");
      const brandRepo = createBrandResellerRepositoryFromEnv(process.env);
      const brand = await brandRepo.getBrandById(input.organization.brandId);
      brandPrimaryColor = brand?.primaryColor ?? null;
    } catch {
      brandPrimaryColor = null;
    }
  }

  const emailPayload = buildPaidInvoiceEmailPayload({
    invoice: input.invoice,
    tenantName: input.tenant.fullName,
    tenantEmail: input.tenant.email,
    organization: input.organization,
    brandPrimaryColor,
    applications: input.applications,
    propertyName: input.propertyName,
    unitLabel: input.unitLabel
  });
  const receiptId = quittanceId(input.invoice.id);
  const channels = getDefaultNotificationChannels();
  const results: NotificationChannelDeliveryStatus[] = [];

  if (channels.includes("email")) {
    const email = isDeliverableTenantEmail(input.tenant.email) ? input.tenant.email.trim() : null;
    const emailResult = await deliverReceiptChannelOnce({
      organizationId: input.organizationId,
      receiptId,
      channel: "email",
      retryFailed: Boolean(input.retryFailed),
      send: async () => {
        if (!email) {
          return "skipped";
        }
        await sendEmail({
          to: email,
          subject: emailPayload.subject,
          html: emailPayload.html,
          organization: input.organization,
          attachments: emailPayload.attachments
        });
        return "sent";
      }
    });
    results.push(emailResult);
  }

  if (channels.includes("whatsapp")) {
    const whatsappRecipient = resolveTenantWhatsAppRecipient({
      phone: input.tenant.phone,
      whatsappNumber: input.tenant.whatsappNumber,
      whatsappOptIn: input.tenant.whatsappOptIn
    });
    const whatsappResult = await deliverReceiptChannelOnce({
      organizationId: input.organizationId,
      receiptId,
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
          amountLabel: formatPaymentAmountLabel(input.paymentAmount),
          currencyCode: input.invoice.currencyCode,
          concerningLabel: buildPaymentConcerningLabel({
            period: input.invoice.period,
            invoiceNumber: input.invoice.invoiceNumber
          }),
          referenceLabel: `QUI-${input.invoice.invoiceNumber}`,
          createMessageId: input.createMessageId
        });
        return "sent";
      }
    });
    results.push(whatsappResult);
  }

  const emailDelivery = results.find((notification) => notification.channel === "email");
  if (emailDelivery?.status === "failed") {
    throw new Error(emailDelivery.error ?? "EMAIL_SEND_FAILED");
  }

  return results;
}

export function shouldSendPaidInvoiceNotification(invoice: Invoice): boolean {
  return invoice.status === "paid";
}

export async function tryNotifyPaidInvoice(params: {
  invoice: Invoice;
  paymentId: string;
  paymentAmount: number;
  organizationId: string;
  tenantId: string;
  invoiceRepository: InvoiceRepository;
  tenantRepository: TenantLeaseRepository;
  organizationRepository?: OrganizationPropertyUnitRepository;
  notifyPaidInvoice?: (
    input: NotifyPaidInvoiceInput,
    deps?: NotifyPaidInvoiceDeps
  ) => ReturnType<typeof notifyPaidInvoice>;
  createMessageId?: () => string;
  retryFailed?: boolean;
}): Promise<void> {
  if (!params.notifyPaidInvoice || !shouldSendPaidInvoiceNotification(params.invoice)) {
    return;
  }

  const tenant = await params.tenantRepository.getTenantById(params.tenantId, params.organizationId);
  if (!tenant) {
    return;
  }

  const organization = params.organizationRepository
    ? await params.organizationRepository.getOrganizationById(params.organizationId)
    : null;
  const detail = await params.invoiceRepository.getInvoiceDetail(
    params.invoice.id,
    params.organizationId
  );
  let propertyName = "Bien";
  let unitLabel = "Logement";
  if (params.organizationRepository) {
    const unit = await params.organizationRepository.getUnitById(
      params.invoice.unitId,
      params.organizationId
    );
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

  try {
    await params.notifyPaidInvoice({
      organizationId: params.organizationId,
      paymentId: params.paymentId,
      paymentAmount: params.paymentAmount,
      invoice: params.invoice,
      tenant: {
        id: tenant.id,
        fullName: tenant.fullName,
        email: tenant.email ?? "",
        phone: tenant.phone,
        whatsappNumber: tenant.whatsappNumber,
        whatsappOptIn: tenant.whatsappOptIn
      },
      organization,
      createMessageId: params.createMessageId ?? (() => randomUUID()),
      applications: detail?.applications ?? [],
      propertyName,
      unitLabel,
      retryFailed: params.retryFailed
    });
    await params.invoiceRepository.markInvoiceEmailSent(params.invoice.id, params.organizationId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    await params.invoiceRepository.markInvoiceEmailFailed(params.invoice.id, params.organizationId, message);
  }
}
