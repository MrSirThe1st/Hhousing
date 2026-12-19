import type { Expense, Payment } from "@hhousing/domain";
import {
  createPostgresExpenseRepository,
  createPostgresFinanceLedgerRepository,
  createPostgresPaymentRepository,
  hasIssuedInvoiceForPeriodOnClient,
  reversePaymentApplicationOnClient,
  runFinanceTransactionFromEnv,
  type CreateExpenseRecordInput,
  type CreatePaymentRecordInput,
  type FinanceLedgerRepository,
  type MarkPaymentPaidRecordInput,
  type UpdateExpenseRecordInput
} from "@hhousing/data-access";
import {
  postLedgerAfterPaymentCreated,
  postLedgerAfterPaymentMarkedPaid,
  postLedgerForExpense,
  voidAndRepostLedgerForExpense,
  voidLedgerEntriesForExpense,
  voidLedgerEntriesForPaymentCancel
} from "./post-payment-ledger";

/**
 * Atomic ops+ledger writes using one pooled connection transaction.
 * Fail-hard: any ledger error rolls back the ops write.
 */

/** Period key for issued-invoice ownership and collection (charge_period or due_date YYYY-MM). */
export function paymentChargePeriod(payment: Pick<Payment, "chargePeriod" | "dueDate">): string {
  return payment.chargePeriod ?? payment.dueDate.slice(0, 7);
}

/**
 * NHO-30: skip create→charge when a non-void issued invoice already owns the period AR.
 */
async function shouldSkipChargeForIssuedInvoice(
  client: Parameters<Parameters<typeof runFinanceTransactionFromEnv>[1]>[0],
  payment: Payment
): Promise<boolean> {
  if (!payment.leaseId) {
    return false;
  }
  return hasIssuedInvoiceForPeriodOnClient(
    client,
    payment.organizationId,
    payment.leaseId,
    paymentChargePeriod(payment)
  );
}

export async function createPaymentWithLedger(input: {
  paymentInput: CreatePaymentRecordInput;
  createLedgerPublicId: () => string;
  createdByUserId?: string | null;
  env?: Record<string, string | undefined>;
}): Promise<Payment> {
  return runFinanceTransactionFromEnv(input.env ?? process.env, async (client) => {
    const paymentRepo = createPostgresPaymentRepository(client);
    const ledger = createPostgresFinanceLedgerRepository(
      client
    );
    const payment = await paymentRepo.createPayment(input.paymentInput);
    // Serialize with issueInvoice for same lease+period (prevents double AR).
    if (payment.leaseId) {
      await client.query(`select pg_advisory_xact_lock(hashtext($1))`, [
        `invchg:${payment.organizationId}:${payment.leaseId}:${paymentChargePeriod(payment)}`
      ]);
    }
    const skipChargeBecauseIssuedInvoice = await shouldSkipChargeForIssuedInvoice(
      client,
      payment
    );
    await postLedgerAfterPaymentCreated({
      payment,
      ledger,
      createPublicId: input.createLedgerPublicId,
      createdByUserId: input.createdByUserId,
      skipChargeBecauseIssuedInvoice
    });
    return payment;
  });
}

export async function markPaymentPaidWithLedger(input: {
  markPaidInput: MarkPaymentPaidRecordInput;
  createLedgerPublicId: () => string;
  createdByUserId?: string | null;
  env?: Record<string, string | undefined>;
  /**
   * NHO-33: run allocate (and optional FX) inside the same TX before ledger post.
   * Return settlementOverride when tenant_payment should use converted invoice currency.
   */
  afterPaidBeforeLedger?: (
    client: Parameters<Parameters<typeof runFinanceTransactionFromEnv>[1]>[0],
    payment: Payment
  ) => Promise<{
    settlementOverride?: { amount: number; currencyCode: string } | null;
  } | void>;
}): Promise<Payment | null> {
  return runFinanceTransactionFromEnv(input.env ?? process.env, async (client) => {
    const paymentRepo = createPostgresPaymentRepository(client);
    const ledger = createPostgresFinanceLedgerRepository(
      client
    );
    const payment = await paymentRepo.markPaymentPaid(input.markPaidInput);
    if (!payment || payment.status !== "paid") {
      return payment;
    }

    let settlementOverride: { amount: number; currencyCode: string } | null | undefined;
    if (input.afterPaidBeforeLedger) {
      const after = await input.afterPaidBeforeLedger(client, payment);
      settlementOverride = after?.settlementOverride;
    }

    await postLedgerAfterPaymentMarkedPaid({
      payment,
      ledger,
      createPublicId: input.createLedgerPublicId,
      createdByUserId: input.createdByUserId,
      settlementOverride: settlementOverride ?? null
    });
    return payment;
  });
}

export async function cancelPaymentWithLedger(input: {
  paymentId: string;
  organizationId: string;
  createLedgerPublicId?: () => string;
  env?: Record<string, string | undefined>;
}): Promise<Payment | null> {
  return runFinanceTransactionFromEnv(input.env ?? process.env, async (client) => {
    const paymentRepo = createPostgresPaymentRepository(client);
    const ledger = createPostgresFinanceLedgerRepository(
      client
    );
    // NHO-32: reverse invoice application (or claw back void-created credit)
    // before ops cancel + ledger void. Reuses same TX client.
    await reversePaymentApplicationOnClient(
      client,
      input.paymentId,
      input.organizationId
    );
    const payment = await paymentRepo.cancelPayment({
      paymentId: input.paymentId,
      organizationId: input.organizationId
    });
    if (!payment) {
      return null;
    }
    await voidLedgerEntriesForPaymentCancel({
      organizationId: input.organizationId,
      paymentId: input.paymentId,
      ledger
    });
    return payment;
  });
}

export async function createExpenseWithLedger(input: {
  expenseInput: CreateExpenseRecordInput;
  createLedgerPublicId: () => string;
  createdByUserId?: string | null;
  env?: Record<string, string | undefined>;
}): Promise<Expense> {
  return runFinanceTransactionFromEnv(input.env ?? process.env, async (client) => {
    const expenseRepo = createPostgresExpenseRepository(client);
    const ledger = createPostgresFinanceLedgerRepository(
      client
    );
    const expense = await expenseRepo.createExpense(input.expenseInput);
    await postLedgerForExpense({
      expense,
      ledger,
      createPublicId: input.createLedgerPublicId,
      createdByUserId: input.createdByUserId
    });
    return expense;
  });
}

export async function updateExpenseWithLedger(input: {
  expenseInput: UpdateExpenseRecordInput;
  createLedgerPublicId: () => string;
  createdByUserId?: string | null;
  env?: Record<string, string | undefined>;
}): Promise<Expense | null> {
  return runFinanceTransactionFromEnv(input.env ?? process.env, async (client) => {
    const expenseRepo = createPostgresExpenseRepository(client);
    const ledger = createPostgresFinanceLedgerRepository(
      client
    );
    const expense = await expenseRepo.updateExpense(input.expenseInput);
    if (!expense) {
      return null;
    }
    await voidAndRepostLedgerForExpense({
      expense,
      ledger,
      createPublicId: input.createLedgerPublicId,
      createdByUserId: input.createdByUserId
    });
    return expense;
  });
}

export async function deleteExpenseWithLedger(input: {
  expenseId: string;
  organizationId: string;
  env?: Record<string, string | undefined>;
}): Promise<boolean> {
  return runFinanceTransactionFromEnv(input.env ?? process.env, async (client) => {
    const expenseRepo = createPostgresExpenseRepository(client);
    const ledger = createPostgresFinanceLedgerRepository(
      client
    );
    await voidLedgerEntriesForExpense({
      organizationId: input.organizationId,
      expenseId: input.expenseId,
      ledger,
      reasonCode: "expense_delete",
      reasonText: `Delete expense ${input.expenseId}`
    });
    return expenseRepo.deleteExpense(input.expenseId, input.organizationId);
  });
}

/** Post ledger entries for already-inserted recurring payments on the same connection. */
export async function postLedgerForPaymentsBatch(input: {
  payments: Payment[];
  ledger: FinanceLedgerRepository;
  createPublicId: () => string;
  createdByUserId?: string | null;
  /**
   * When provided, NHO-30 skip-charge is evaluated per payment against issued invoices.
   * Required for generate-recurring / create paths that may race issue-before-collect.
   */
  queryable?: Parameters<Parameters<typeof runFinanceTransactionFromEnv>[1]>[0];
}): Promise<void> {
  for (const payment of input.payments) {
    if (input.queryable && payment.leaseId) {
      await input.queryable.query(`select pg_advisory_xact_lock(hashtext($1))`, [
        `invchg:${payment.organizationId}:${payment.leaseId}:${paymentChargePeriod(payment)}`
      ]);
    }
    const skipChargeBecauseIssuedInvoice = input.queryable
      ? await shouldSkipChargeForIssuedInvoice(input.queryable, payment)
      : false;
    await postLedgerAfterPaymentCreated({
      payment,
      ledger: input.ledger,
      createPublicId: input.createPublicId,
      createdByUserId: input.createdByUserId,
      skipChargeBecauseIssuedInvoice
    });
  }
}

export async function generateMonthlyChargesWithLedger(input: {
  organizationId: string;
  period: string;
  createLedgerPublicId: () => string;
  env?: Record<string, string | undefined>;
}): Promise<{ count: number; payments: Payment[] }> {
  return runFinanceTransactionFromEnv(input.env ?? process.env, async (client) => {
    const paymentRepo = createPostgresPaymentRepository(client);
    const ledger = createPostgresFinanceLedgerRepository(
      client
    );
    const generated = await paymentRepo.generateMonthlyCharges(
      input.organizationId,
      input.period
    );
    await postLedgerForPaymentsBatch({
      payments: generated.payments,
      ledger,
      createPublicId: input.createLedgerPublicId,
      queryable: client
    });
    return generated;
  });
}
