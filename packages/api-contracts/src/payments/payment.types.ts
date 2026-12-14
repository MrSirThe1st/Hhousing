import type {
  Payment,
  PaymentBillingFrequency,
  PaymentKind,
  PaymentMethod
} from "@hhousing/domain";

export interface CreatePaymentInput {
  organizationId: string;
  leaseId: string;
  tenantId: string;
  amount: number;
  currencyCode: string;
  dueDate: string;
  note: string | null;
  paymentKind?: PaymentKind;
  billingFrequency?: PaymentBillingFrequency;
  sourceLeaseChargeTemplateId?: string | null;
  isInitialCharge?: boolean;
  /** NHO-36: optional collection channel (requires migration 0078). */
  paymentMethod?: PaymentMethod | null;
}

export type CreatePaymentOutput = Payment;

export interface MarkPaymentPaidInput {
  paymentId: string;
  organizationId: string;
  paidDate: string;
  /** NHO-36: optional collection channel set/updated on mark-paid (requires 0078). */
  paymentMethod?: PaymentMethod | null;
  /** NHO-33: optional exchange rate book id for cross-currency settlement. */
  exchangeRateId?: string | null;
}

export type MarkPaymentPaidOutput = Payment;

export interface ListPaymentsFilter {
  organizationId: string;
  leaseId?: string;
  status?: string;
}

export interface ListPaymentsOutput {
  payments: Payment[];
}
