import { createHash } from "crypto";
import type { Expense, Payment, PostedLedgerEntry } from "@hhousing/domain";
import { mapPaymentKindToLedgerPost } from "@hhousing/domain";
import type { FinanceLedgerRepository } from "@hhousing/data-access";

/**
 * Ledger posting for payment / expense / move-out events (NHO-21–23 + cutover).
 *
 * Fail-hard policy: ledger post failures throw after logging. Ops+ledger should
 * run in one DB transaction where feasible so create does not leave orphan ops rows.
 *
 * Migration 0071 (operating_expense catalog + idempotency index) is live —
 * expense posts throw on failure (no soft-skip).
 */

export type PaymentLedgerWriteTrigger = "create" | "mark_paid";

export interface PostLedgerForPaymentEventInput {
  payment: Payment;
  trigger: PaymentLedgerWriteTrigger;
  ledger: FinanceLedgerRepository;
  createPublicId: () => string;
  createdByUserId?: string | null;
  /**
   * NHO-30: when an issued invoice already posted (or linked) the period charge,
   * payment create must not double-post a charge. Mark-paid remains settlement-only.
   */
  skipChargeBecauseIssuedInvoice?: boolean;
  /**
   * NHO-33: when cross-currency FX applied, post tenant_payment in invoice currency
   * for the converted amount (not the original payment currency/amount).
   */
  settlementOverride?: {
    amount: number;
    currencyCode: string;
  } | null;
}

function sourceIdForPaymentMapping(
  paymentId: string,
  categoryCode: string
): string {
  if (categoryCode === "tenant_payment") {
    return `${paymentId}:payment`;
  }
  if (categoryCode === "deposit_received") {
    return `${paymentId}:deposit_received`;
  }
  return `${paymentId}:charge`;
}

/**
 * Posts a single lifecycle mapping for a payment event.
 * Returns null when the domain mapper says no post is required.
 */
export async function postLedgerForPaymentEvent(
  input: PostLedgerForPaymentEventInput
): Promise<PostedLedgerEntry | null> {
  const mapping = mapPaymentKindToLedgerPost({
    paymentKind: input.payment.paymentKind,
    trigger: input.trigger,
    status: input.payment.status
  });

  if (!mapping) {
    return null;
  }

  // NHO-30: mark_paid is settlement-only (tenant_payment / deposit_received).
  // Never post a charge from mark_paid, even if mapper ever changes.
  if (input.trigger === "mark_paid" && mapping.entryType === "charge") {
    return null;
  }

  // Issued-period restraint: skip create→charge when invoice already owns the AR.
  if (
    input.trigger === "create" &&
    mapping.entryType === "charge" &&
    input.skipChargeBecauseIssuedInvoice
  ) {
    return null;
  }

  const effectiveDate =
    input.trigger === "mark_paid"
      ? (input.payment.paidDate ?? input.payment.dueDate)
      : input.payment.dueDate;

  const amount = input.settlementOverride?.amount ?? input.payment.amount;
  const currencyCode =
    input.settlementOverride?.currencyCode ?? input.payment.currencyCode;

  try {
    return await input.ledger.postEntry({
      publicId: input.createPublicId(),
      organizationId: input.payment.organizationId,
      leaseId: input.payment.leaseId,
      tenantId: input.payment.tenantId,
      paymentId: input.payment.id,
      sourceType: "payment",
      sourceId: sourceIdForPaymentMapping(input.payment.id, mapping.categoryCode),
      entryType: mapping.entryType,
      categoryCode: mapping.categoryCode,
      accountCode: mapping.accountCode,
      direction: mapping.direction,
      amount,
      currencyCode,
      effectiveDate,
      createdByUserId: input.createdByUserId ?? null
    });
  } catch (error) {
    console.error("LEDGER_POST_FAILED_AFTER_PAYMENT_WRITE", {
      paymentId: input.payment.id,
      organizationId: input.payment.organizationId,
      trigger: input.trigger,
      paymentKind: input.payment.paymentKind,
      error: error instanceof Error ? error.message : String(error)
    });
    throw error;
  }
}

/**
 * After payment create: post charge (or deposit_received if create-as-paid deposit).
 * Create-as-paid non-deposit also posts the mark_paid payment credit (two idempotent posts).
 */
export async function postLedgerAfterPaymentCreated(
  input: Omit<PostLedgerForPaymentEventInput, "trigger">
): Promise<PostedLedgerEntry[]> {
  const posted: PostedLedgerEntry[] = [];

  const createPost = await postLedgerForPaymentEvent({ ...input, trigger: "create" });
  if (createPost) {
    posted.push(createPost);
  }

  if (
    input.payment.status === "paid" &&
    input.payment.paymentKind !== "deposit"
  ) {
    const paidPost = await postLedgerForPaymentEvent({ ...input, trigger: "mark_paid" });
    if (paidPost) {
      posted.push(paidPost);
    }
  }

  return posted;
}

/** After mark_paid (or PawaPay finalize): post payment credit or deposit_received. */
export async function postLedgerAfterPaymentMarkedPaid(
  input: Omit<PostLedgerForPaymentEventInput, "trigger">
): Promise<PostedLedgerEntry | null> {
  return postLedgerForPaymentEvent({ ...input, trigger: "mark_paid" });
}

export interface PostLedgerForExpenseInput {
  expense: Expense;
  ledger: FinanceLedgerRepository;
  createPublicId: () => string;
  createdByUserId?: string | null;
}

/**
 * Posts operating expense charge. Requires live 0071 catalog — fail-hard on error.
 */
export async function postLedgerForExpense(
  input: PostLedgerForExpenseInput
): Promise<PostedLedgerEntry> {
  try {
    return await input.ledger.postEntry({
      publicId: input.createPublicId(),
      organizationId: input.expense.organizationId,
      leaseId: null,
      tenantId: null,
      paymentId: null,
      sourceType: "expense",
      sourceId: input.expense.id,
      entryType: "charge",
      categoryCode: "operating_expense_charge",
      accountCode: "operating_expense",
      direction: "debit",
      amount: input.expense.amount,
      currencyCode: input.expense.currencyCode,
      effectiveDate: input.expense.expenseDate,
      reasonText: input.expense.title,
      createdByUserId: input.createdByUserId ?? null
    });
  } catch (error) {
    console.error("LEDGER_POST_FAILED_AFTER_EXPENSE_WRITE", {
      expenseId: input.expense.id,
      organizationId: input.expense.organizationId,
      error: error instanceof Error ? error.message : String(error)
    });
    throw error;
  }
}

/** Void all posted ledger rows for an expense source, then optionally repost. */
export async function voidLedgerEntriesForExpense(input: {
  organizationId: string;
  expenseId: string;
  ledger: FinanceLedgerRepository;
  reasonCode?: string;
  reasonText?: string;
}): Promise<PostedLedgerEntry[]> {
  const existing = await input.ledger.findBySource(
    input.organizationId,
    "expense",
    input.expenseId
  );
  const voided: PostedLedgerEntry[] = [];
  for (const entry of existing) {
    if (entry.status !== "posted") {
      continue;
    }
    voided.push(
      await input.ledger.voidEntry({
        organizationId: input.organizationId,
        ledgerEventId: entry.ledgerEventId,
        reasonCode: input.reasonCode ?? "expense_change",
        reasonText: input.reasonText ?? `Void expense ${input.expenseId}`
      })
    );
  }
  return voided;
}

/**
 * Expense update path: void prior posted expense ledger rows, then post the new shape.
 */
export async function voidAndRepostLedgerForExpense(input: {
  expense: Expense;
  ledger: FinanceLedgerRepository;
  createPublicId: () => string;
  createdByUserId?: string | null;
}): Promise<PostedLedgerEntry> {
  await voidLedgerEntriesForExpense({
    organizationId: input.expense.organizationId,
    expenseId: input.expense.id,
    ledger: input.ledger,
    reasonCode: "expense_update",
    reasonText: `Void before expense update ${input.expense.id}`
  });
  return postLedgerForExpense(input);
}

/** Void/reverse-related posts when a payment is cancelled. */
export async function voidLedgerEntriesForPaymentCancel(input: {
  organizationId: string;
  paymentId: string;
  ledger: FinanceLedgerRepository;
  reasonCode?: string;
  reasonText?: string;
}): Promise<PostedLedgerEntry[]> {
  const existing = await input.ledger.findPostedByPaymentId(
    input.organizationId,
    input.paymentId
  );
  const voided: PostedLedgerEntry[] = [];
  for (const entry of existing) {
    voided.push(
      await input.ledger.voidEntry({
        organizationId: input.organizationId,
        ledgerEventId: entry.ledgerEventId,
        reasonCode: input.reasonCode ?? "payment_cancel",
        reasonText: input.reasonText ?? `Cancel payment ${input.paymentId}`
      })
    );
  }
  return voided;
}

/**
 * NHO-32 helper (mirrors invoice-repo void path): void invoice-owned charge and
 * optional applied-payment settlements via existing voidEntry primitive.
 * Prefer repository.voidInvoice for the full unwind+credit path; this is for
 * callers that already hold a ledger handle.
 */
export async function voidLedgerEntriesForInvoice(input: {
  organizationId: string;
  invoiceId: string;
  ledger: FinanceLedgerRepository;
  ledgerChargeEventId?: number | null;
  legacyChargeLinked?: boolean;
  appliedPaymentIds?: readonly string[];
  reasonText?: string;
}): Promise<PostedLedgerEntry[]> {
  const voided: PostedLedgerEntry[] = [];
  const reasonText = input.reasonText ?? `Void invoice ${input.invoiceId}`;

  if (!input.legacyChargeLinked && input.ledgerChargeEventId != null) {
    try {
      voided.push(
        await input.ledger.voidEntry({
          organizationId: input.organizationId,
          ledgerEventId: input.ledgerChargeEventId,
          reasonCode: "invoice_void",
          reasonText
        })
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message !== "LEDGER_ENTRY_NOT_FOUND_OR_NOT_POSTED") {
        throw error;
      }
    }
  }

  const bySource = await input.ledger.findBySource(
    input.organizationId,
    "invoice",
    `${input.invoiceId}:charge`
  );
  for (const entry of bySource) {
    if (entry.status !== "posted") {
      continue;
    }
    voided.push(
      await input.ledger.voidEntry({
        organizationId: input.organizationId,
        ledgerEventId: entry.ledgerEventId,
        reasonCode: "invoice_void",
        reasonText
      })
    );
  }

  for (const paymentId of input.appliedPaymentIds ?? []) {
    const paymentVoided = await voidLedgerEntriesForPaymentCancel({
      organizationId: input.organizationId,
      paymentId,
      ledger: input.ledger,
      reasonCode: "invoice_void",
      reasonText: `Void invoice ${input.invoiceId} settlement for payment ${paymentId}`
    });
    voided.push(...paymentVoided);
  }

  return voided;
}

export interface PostDepositRefundLedgerInput {
  organizationId: string;
  leaseId: string;
  tenantId?: string | null;
  moveOutId: string;
  refundAmount: number;
  currencyCode: string;
  effectiveDate: string;
  ledger: FinanceLedgerRepository;
  createPublicId: () => string;
  createdByUserId?: string | null;
}

/** Posts deposit_refund liability debit for the non-retained portion. Retention is not revenue. */
export async function postLedgerForDepositRefund(
  input: PostDepositRefundLedgerInput
): Promise<PostedLedgerEntry | null> {
  if (!(input.refundAmount > 0)) {
    return null;
  }

  try {
    return await input.ledger.postEntry({
      publicId: input.createPublicId(),
      organizationId: input.organizationId,
      leaseId: input.leaseId,
      tenantId: input.tenantId ?? null,
      paymentId: null,
      sourceType: "move_out",
      sourceId: `${input.moveOutId}:deposit_refund`,
      entryType: "liability_movement",
      categoryCode: "deposit_refund",
      accountCode: "deposit_liability",
      direction: "debit",
      amount: input.refundAmount,
      currencyCode: input.currencyCode,
      effectiveDate: input.effectiveDate,
      createdByUserId: input.createdByUserId ?? null
    });
  } catch (error) {
    console.error("LEDGER_POST_FAILED_AFTER_MOVE_OUT_REFUND", {
      moveOutId: input.moveOutId,
      organizationId: input.organizationId,
      leaseId: input.leaseId,
      error: error instanceof Error ? error.message : String(error)
    });
    throw error;
  }
}

export function canonicalizeForHash(value: unknown): unknown {
  if (value === null || typeof value !== "object") {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(canonicalizeForHash);
  }

  const record = value as Record<string, unknown>;
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(record).sort()) {
    sorted[key] = canonicalizeForHash(record[key]);
  }
  return sorted;
}

export function hashClosureSnapshot(snapshot: unknown): string {
  const canonical = JSON.stringify(canonicalizeForHash(snapshot));
  return createHash("sha256").update(canonical).digest("hex");
}

export interface BuildMoveOutClosureSnapshotInput {
  organizationId: string;
  leaseId: string;
  ledger: FinanceLedgerRepository;
  /** When known (e.g. after refund post); otherwise uses org latest event id. */
  upToEventId?: number | null;
}

export interface MoveOutClosureSnapshotResult {
  closureLedgerEventId: number | null;
  snapshot: PostedLedgerEntry[];
  hash: string;
}

export async function buildMoveOutClosureSnapshot(
  input: BuildMoveOutClosureSnapshotInput
): Promise<MoveOutClosureSnapshotResult> {
  const upToEventId =
    input.upToEventId !== undefined
      ? input.upToEventId
      : await input.ledger.getLatestEventId(input.organizationId);

  if (upToEventId === null) {
    const empty: PostedLedgerEntry[] = [];
    return {
      closureLedgerEventId: null,
      snapshot: empty,
      hash: hashClosureSnapshot(empty)
    };
  }

  const snapshot = await input.ledger.listEntriesUpToEventId(
    input.organizationId,
    upToEventId,
    { leaseId: input.leaseId }
  );

  return {
    closureLedgerEventId: upToEventId,
    snapshot,
    hash: hashClosureSnapshot(snapshot)
  };
}

export interface CompleteMoveOutLedgerBundleInput {
  organizationId: string;
  leaseId: string;
  tenantId?: string | null;
  moveOutId: string;
  depositRefundAmount: number;
  currencyCode: string;
  effectiveDate: string;
  ledger: FinanceLedgerRepository;
  createPublicId: () => string;
  createdByUserId?: string | null;
}

/** Posts refund (if any) then builds immutable closure snapshot for V1 completion. */
export async function postMoveOutCompletionLedger(
  input: CompleteMoveOutLedgerBundleInput
): Promise<MoveOutClosureSnapshotResult> {
  const refundPost = await postLedgerForDepositRefund({
    organizationId: input.organizationId,
    leaseId: input.leaseId,
    tenantId: input.tenantId,
    moveOutId: input.moveOutId,
    refundAmount: input.depositRefundAmount,
    currencyCode: input.currencyCode,
    effectiveDate: input.effectiveDate,
    ledger: input.ledger,
    createPublicId: input.createPublicId,
    createdByUserId: input.createdByUserId
  });

  return buildMoveOutClosureSnapshot({
    organizationId: input.organizationId,
    leaseId: input.leaseId,
    ledger: input.ledger,
    upToEventId: refundPost?.ledgerEventId ?? undefined
  });
}
