import type { Expense, Payment } from "@hhousing/domain";
import {
  createPostgresExpenseRepository,
  createPostgresFinanceLedgerRepository,
  createPostgresPaymentRepository,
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
    await postLedgerAfterPaymentCreated({
      payment,
      ledger,
      createPublicId: input.createLedgerPublicId,
      createdByUserId: input.createdByUserId
    });
    return payment;
  });
}

export async function markPaymentPaidWithLedger(input: {
  markPaidInput: MarkPaymentPaidRecordInput;
  createLedgerPublicId: () => string;
  createdByUserId?: string | null;
  env?: Record<string, string | undefined>;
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
    await postLedgerAfterPaymentMarkedPaid({
      payment,
      ledger,
      createPublicId: input.createLedgerPublicId,
      createdByUserId: input.createdByUserId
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
}): Promise<void> {
  for (const payment of input.payments) {
    await postLedgerAfterPaymentCreated({
      payment,
      ledger: input.ledger,
      createPublicId: input.createPublicId,
      createdByUserId: input.createdByUserId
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
      createPublicId: input.createLedgerPublicId
    });
    return generated;
  });
}
