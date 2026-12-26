import type { InvoiceRepository, PaymentRepository, TenantLeaseRepository } from "@hhousing/data-access";
import type { LeaseWithTenantView } from "@hhousing/api-contracts";
import type { ScopedPortfolioData } from "../operator-scope-portfolio";
import {
  buildPaymentReceiptRecord,
  buildQuittanceRecord,
  parseReceiptId,
  paymentMatchesInvoicePeriod,
  paymentPeriodKey,
  type PaymentReceiptRecord,
  type QuittanceRecord,
  type ReceiptRecord
} from "./receipt-model";

export interface ReceiptCatalog {
  paymentReceipts: PaymentReceiptRecord[];
  quittances: QuittanceRecord[];
}

function propertyUnitLabels(
  scoped: ScopedPortfolioData,
  lease: LeaseWithTenantView | undefined
): { propertyName: string; unitLabel: string } {
  if (!lease) {
    return { propertyName: "Bien", unitLabel: "Logement" };
  }

  for (const item of scoped.properties) {
    const unit = item.units.find((candidate) => candidate.id === lease.unitId);
    if (unit) {
      return { propertyName: item.property.name, unitLabel: unit.unitNumber };
    }
  }

  return { propertyName: "Bien", unitLabel: "Logement" };
}

export async function loadReceiptCatalog(input: {
  organizationId: string;
  scoped: ScopedPortfolioData;
  paymentRepository: PaymentRepository;
  invoiceRepository: InvoiceRepository;
  leaseRepository: TenantLeaseRepository;
}): Promise<ReceiptCatalog> {
  const leaseIds = [...input.scoped.leaseIds];
  const payments = input.paymentRepository.listPaymentsByOrganizationAndLeaseIds
    ? await input.paymentRepository.listPaymentsByOrganizationAndLeaseIds(
        input.organizationId,
        leaseIds
      )
    : [];
  const [invoices, applications, leases] = await Promise.all([
    input.invoiceRepository.listInvoices({ organizationId: input.organizationId }),
    input.invoiceRepository.listInvoicePaymentApplications(input.organizationId),
    input.leaseRepository.listLeasesByOrganization(input.organizationId)
  ]);

  const scopedInvoices = invoices.filter((invoice) => input.scoped.leaseIds.has(invoice.leaseId));
  const leaseMap = new Map(leases.map((lease) => [lease.id, lease]));
  const invoiceMap = new Map(scopedInvoices.map((invoice) => [invoice.id, invoice]));
  const applicationByPaymentId = new Map(
    applications
      .filter((application) => invoiceMap.has(application.invoiceId))
      .map((application) => [application.paymentId, application])
  );
  const invoiceByLeasePeriod = new Map(
    scopedInvoices
      .filter((invoice) => invoice.period && invoice.status !== "void")
      .map((invoice) => [`${invoice.leaseId}:${invoice.period}`, invoice])
  );
  const applicationsByInvoiceId = new Map<string, typeof applications>();
  for (const application of applications) {
    if (!invoiceMap.has(application.invoiceId)) {
      continue;
    }
    const current = applicationsByInvoiceId.get(application.invoiceId) ?? [];
    current.push(application);
    applicationsByInvoiceId.set(application.invoiceId, current);
  }

  const paymentReceipts: PaymentReceiptRecord[] = [];
  for (const payment of payments) {
    if (!input.scoped.leaseIds.has(payment.leaseId)) {
      continue;
    }
    const application = applicationByPaymentId.get(payment.id) ?? null;
    const invoice = application
      ? invoiceMap.get(application.invoiceId) ?? null
      : payment.status === "cancelled"
        ? invoiceByLeasePeriod.get(`${payment.leaseId}:${paymentPeriodKey(payment)}`) ?? null
        : null;
    const lease = leaseMap.get(payment.leaseId);
    const labels = propertyUnitLabels(input.scoped, lease);
    const receipt = buildPaymentReceiptRecord({
      payment,
      tenantName: lease?.tenantFullName ?? "Locataire",
      propertyName: labels.propertyName,
      unitLabel: labels.unitLabel,
      application,
      invoice
    });
    if (receipt) {
      paymentReceipts.push(receipt);
    }
  }

  const cancelledPayments = payments.filter(
    (payment) => payment.status === "cancelled" && Boolean(payment.paidDate)
  );

  const quittances: QuittanceRecord[] = [];
  for (const invoice of scopedInvoices) {
    const lease = leaseMap.get(invoice.leaseId);
    const labels = propertyUnitLabels(input.scoped, lease);
    const matchingCancelledPayments = cancelledPayments.filter((payment) =>
      paymentMatchesInvoicePeriod(payment, invoice)
    );
    const cancelledCoverage = matchingCancelledPayments
      .filter((payment) => payment.currencyCode === invoice.currencyCode)
      .reduce((sum, payment) => sum + payment.amount, 0);
    const hasCrossCurrencyCancelledPayment = matchingCancelledPayments.some(
      (payment) => payment.currencyCode !== invoice.currencyCode
    );
    const cancelledAfterSettlement =
      invoice.status !== "paid" &&
      invoice.status !== "void" &&
      matchingCancelledPayments.length > 0 &&
      (invoice.amountPaid + cancelledCoverage >= invoice.totalAmount || hasCrossCurrencyCancelledPayment);
    const settlementDateFallback =
      matchingCancelledPayments
        .map((payment) => payment.paidDate)
        .filter((paidDate): paidDate is string => Boolean(paidDate))
        .sort()
        .at(-1) ?? null;
    const quittance = buildQuittanceRecord({
      invoice,
      tenantName: lease?.tenantFullName ?? "Locataire",
      propertyName: labels.propertyName,
      unitLabel: labels.unitLabel,
      applications: applicationsByInvoiceId.get(invoice.id) ?? [],
      cancelledAfterSettlement,
      settlementDateFallback
    });
    if (quittance) {
      quittances.push(quittance);
    }
  }

  paymentReceipts.sort((left, right) => right.paidDate.localeCompare(left.paidDate));
  quittances.sort((left, right) => (right.paidAt ?? "").localeCompare(left.paidAt ?? ""));

  return { paymentReceipts, quittances };
}

export async function loadReceiptById(input: {
  receiptId: string;
  organizationId: string;
  scoped: ScopedPortfolioData;
  paymentRepository: PaymentRepository;
  invoiceRepository: InvoiceRepository;
  leaseRepository: TenantLeaseRepository;
}): Promise<ReceiptRecord | null> {
  const parsed = parseReceiptId(input.receiptId);
  if (!parsed) {
    return null;
  }

  const catalog = await loadReceiptCatalog(input);
  if (parsed.kind === "payment") {
    return catalog.paymentReceipts.find((receipt) => receipt.paymentId === parsed.sourceId) ?? null;
  }
  return catalog.quittances.find((receipt) => receipt.invoiceId === parsed.sourceId) ?? null;
}
