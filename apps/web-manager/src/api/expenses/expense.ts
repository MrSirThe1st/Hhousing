import type {
  ApiResult,
  AuthSession,
  CreateExpenseOutput,
  DeleteExpenseOutput,
  ListExpensesOutput
} from "@hhousing/api-contracts";
import {
  Permission,
  parseCreateExpenseInput,
  parseExpenseCategory,
  parseUpdateExpenseInput,
  type ExpenseCategory
} from "@hhousing/api-contracts";
import type { ExpenseRepository, FinanceLedgerRepository } from "@hhousing/data-access";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../shared";
import type { TeamPermissionRepository } from "../organizations/permissions";
import { requirePermission } from "../organizations/permissions";
import { logOperatorAuditEvent } from "../audit-log";
import {
  postLedgerForExpense,
  voidAndRepostLedgerForExpense,
  voidLedgerEntriesForExpense
} from "../finance/post-payment-ledger";
import {
  createExpenseWithLedger,
  deleteExpenseWithLedger,
  updateExpenseWithLedger
} from "../finance/finance-write-transaction";

export interface CreateExpenseRequest {
  body: unknown;
  session: AuthSession | null;
}

export interface CreateExpenseResponse {
  status: number;
  body: ApiResult<CreateExpenseOutput>;
}

export interface CreateExpenseDeps {
  repository: ExpenseRepository;
  createId: () => string;
  teamFunctionsRepository: TeamPermissionRepository;
  /** Ledger dual-write / cutover. Optional for tests. */
  ledger?: FinanceLedgerRepository;
  createLedgerPublicId?: () => string;
  /** When true (production routes), ops+ledger share one DB transaction. */
  transactional?: boolean;
}

export async function createExpense(
  request: CreateExpenseRequest,
  deps: CreateExpenseDeps
): Promise<CreateExpenseResponse> {
  const sessionResult = requireOperatorSession(request.session);
  if (!sessionResult.success) {
    return { status: mapErrorCodeToHttpStatus(sessionResult.code), body: sessionResult };
  }

  const permissionResult = await requirePermission(
    sessionResult.data,
    Permission.RECORD_PAYMENT,
    deps.teamFunctionsRepository,
    true
  );
  if (!permissionResult.success) {
    return { status: 403, body: permissionResult };
  }

  const parsed = parseCreateExpenseInput(request.body);
  if (!parsed.success) {
    return { status: mapErrorCodeToHttpStatus(parsed.code), body: parsed };
  }

  if (parsed.data.organizationId !== sessionResult.data.organizationId) {
    return {
      status: 403,
      body: { success: false, code: "FORBIDDEN", error: "Organization mismatch" }
    };
  }

  const expenseInput = {
    id: deps.createId(),
    organizationId: parsed.data.organizationId,
    propertyId: parsed.data.propertyId ?? null,
    unitId: parsed.data.unitId ?? null,
    title: parsed.data.title,
    category: parsed.data.category,
    vendorName: parsed.data.vendorName,
    payeeName: parsed.data.payeeName,
    amount: parsed.data.amount,
    currencyCode: parsed.data.currencyCode,
    expenseDate: parsed.data.expenseDate,
    note: parsed.data.note
  };

  let expense;
  try {
    if (deps.ledger && deps.transactional) {
      expense = await createExpenseWithLedger({
        expenseInput,
        createLedgerPublicId: deps.createLedgerPublicId ?? deps.createId,
        createdByUserId: sessionResult.data.userId
      });
    } else {
      expense = await deps.repository.createExpense(expenseInput);
      if (deps.ledger) {
        try {
          await postLedgerForExpense({
            expense,
            ledger: deps.ledger,
            createPublicId: deps.createLedgerPublicId ?? deps.createId,
            createdByUserId: sessionResult.data.userId
          });
        } catch {
          return {
            status: 500,
            body: {
              success: false,
              code: "INTERNAL_ERROR",
              error: "Ledger posting failed after expense create"
            }
          };
        }
      }
    }
  } catch (error) {
    if (error instanceof Error && error.message === "EXPENSE_SCOPE_NOT_FOUND") {
      return {
        status: 404,
        body: { success: false, code: "NOT_FOUND", error: "Expense scope not found" }
      };
    }
    if (deps.ledger && deps.transactional) {
      return {
        status: 500,
        body: {
          success: false,
          code: "INTERNAL_ERROR",
          error: "Ledger posting failed after expense create"
        }
      };
    }
    throw error;
  }

  await logOperatorAuditEvent({
    session: sessionResult.data,
    actionKey: "finance.expense.created",
    entityType: "expense",
    entityId: expense.id,
    metadata: {
      propertyId: expense.propertyId,
      unitId: expense.unitId,
      amount: expense.amount,
      currencyCode: expense.currencyCode,
      category: expense.category
    }
  });

  return { status: 201, body: { success: true, data: expense } };
}

export interface ListExpensesRequest {
  organizationId: string | null;
  propertyId: string | null;
  category: string | null;
  session: AuthSession | null;
}

export interface ListExpensesResponse {
  status: number;
  body: ApiResult<ListExpensesOutput>;
}

export interface ListExpensesDeps {
  repository: ExpenseRepository;
  teamFunctionsRepository: TeamPermissionRepository;
}

export interface UpdateExpenseRequest {
  expenseId: string;
  body: unknown;
  session: AuthSession | null;
}

export interface UpdateExpenseResponse {
  status: number;
  body: ApiResult<CreateExpenseOutput>;
}

export interface UpdateExpenseDeps {
  repository: ExpenseRepository;
  teamFunctionsRepository: TeamPermissionRepository;
  ledger?: FinanceLedgerRepository;
  createLedgerPublicId?: () => string;
  transactional?: boolean;
}

export interface DeleteExpenseRequest {
  expenseId: string;
  session: AuthSession | null;
}

export interface DeleteExpenseResponse {
  status: number;
  body: ApiResult<DeleteExpenseOutput>;
}

export interface DeleteExpenseDeps {
  repository: ExpenseRepository;
  teamFunctionsRepository: TeamPermissionRepository;
  ledger?: FinanceLedgerRepository;
  transactional?: boolean;
}

function parseCategory(category: string | null): ApiResult<ExpenseCategory | undefined> {
  if (category === null) {
    return { success: true, data: undefined };
  }

  const parsed = parseExpenseCategory(category);
  if (parsed === null) {
    return { success: false, code: "VALIDATION_ERROR", error: "category is invalid" };
  }

  return { success: true, data: parsed };
}

export async function listExpenses(
  request: ListExpensesRequest,
  deps: ListExpensesDeps
): Promise<ListExpensesResponse> {
  const sessionResult = requireOperatorSession(request.session);
  if (!sessionResult.success) {
    return { status: mapErrorCodeToHttpStatus(sessionResult.code), body: sessionResult };
  }

  const permissionResult = await requirePermission(
    sessionResult.data,
    Permission.VIEW_PAYMENTS,
    deps.teamFunctionsRepository
  );
  if (!permissionResult.success) {
    return { status: 403, body: permissionResult };
  }

  const organizationId = request.organizationId ?? sessionResult.data.organizationId ?? "";
  if (organizationId !== sessionResult.data.organizationId) {
    return {
      status: 403,
      body: { success: false, code: "FORBIDDEN", error: "Organization mismatch" }
    };
  }

  const categoryResult = parseCategory(request.category);
  if (!categoryResult.success) {
    return { status: mapErrorCodeToHttpStatus(categoryResult.code), body: categoryResult };
  }

  const expenses = await deps.repository.listExpenses({
    organizationId,
    propertyId: request.propertyId ?? undefined,
    category: categoryResult.data
  });

  return { status: 200, body: { success: true, data: { expenses } } };
}

export async function updateExpense(
  request: UpdateExpenseRequest,
  deps: UpdateExpenseDeps
): Promise<UpdateExpenseResponse> {
  const sessionResult = requireOperatorSession(request.session);
  if (!sessionResult.success) {
    return { status: mapErrorCodeToHttpStatus(sessionResult.code), body: sessionResult };
  }

  const permissionResult = await requirePermission(
    sessionResult.data,
    Permission.RECORD_PAYMENT,
    deps.teamFunctionsRepository,
    true
  );
  if (!permissionResult.success) {
    return { status: 403, body: permissionResult };
  }

  const parsed = parseUpdateExpenseInput(request.body);
  if (!parsed.success) {
    return { status: mapErrorCodeToHttpStatus(parsed.code), body: parsed };
  }

  if (parsed.data.organizationId !== sessionResult.data.organizationId) {
    return {
      status: 403,
      body: { success: false, code: "FORBIDDEN", error: "Organization mismatch" }
    };
  }

  const expenseInput = {
    id: request.expenseId,
    organizationId: parsed.data.organizationId,
    propertyId: parsed.data.propertyId ?? null,
    unitId: parsed.data.unitId ?? null,
    title: parsed.data.title,
    category: parsed.data.category,
    vendorName: parsed.data.vendorName,
    payeeName: parsed.data.payeeName,
    amount: parsed.data.amount,
    currencyCode: parsed.data.currencyCode,
    expenseDate: parsed.data.expenseDate,
    note: parsed.data.note
  };

  let expense;
  try {
    if (deps.ledger && deps.transactional) {
      expense = await updateExpenseWithLedger({
        expenseInput,
        createLedgerPublicId: deps.createLedgerPublicId ?? (() => `fle_${request.expenseId}`),
        createdByUserId: sessionResult.data.userId
      });
    } else {
      expense = await deps.repository.updateExpense(expenseInput);
      if (deps.ledger && expense) {
        await voidAndRepostLedgerForExpense({
          expense,
          ledger: deps.ledger,
          createPublicId: deps.createLedgerPublicId ?? (() => `fle_${request.expenseId}`),
          createdByUserId: sessionResult.data.userId
        });
      }
    }
  } catch {
    if (deps.ledger) {
      return {
        status: 500,
        body: {
          success: false,
          code: "INTERNAL_ERROR",
          error: "Ledger posting failed after expense update"
        }
      };
    }
    throw new Error("Expense update failed");
  }

  if (!expense) {
    return {
      status: 404,
      body: { success: false, code: "NOT_FOUND", error: "Expense not found" }
    };
  }

  await logOperatorAuditEvent({
    session: sessionResult.data,
    actionKey: "finance.expense.updated",
    entityType: "expense",
    entityId: expense.id,
    metadata: {
      propertyId: expense.propertyId,
      unitId: expense.unitId,
      amount: expense.amount,
      currencyCode: expense.currencyCode,
      category: expense.category
    }
  });

  return { status: 200, body: { success: true, data: expense } };
}

export async function deleteExpense(
  request: DeleteExpenseRequest,
  deps: DeleteExpenseDeps
): Promise<DeleteExpenseResponse> {
  const sessionResult = requireOperatorSession(request.session);
  if (!sessionResult.success) {
    return { status: mapErrorCodeToHttpStatus(sessionResult.code), body: sessionResult };
  }

  const permissionResult = await requirePermission(
    sessionResult.data,
    Permission.RECORD_PAYMENT,
    deps.teamFunctionsRepository,
    true
  );
  if (!permissionResult.success) {
    return { status: 403, body: permissionResult };
  }

  let deleted: boolean;
  try {
    if (deps.ledger && deps.transactional) {
      deleted = await deleteExpenseWithLedger({
        expenseId: request.expenseId,
        organizationId: sessionResult.data.organizationId
      });
    } else {
      if (deps.ledger) {
        await voidLedgerEntriesForExpense({
          organizationId: sessionResult.data.organizationId,
          expenseId: request.expenseId,
          ledger: deps.ledger,
          reasonCode: "expense_delete",
          reasonText: `Delete expense ${request.expenseId}`
        });
      }
      deleted = await deps.repository.deleteExpense(
        request.expenseId,
        sessionResult.data.organizationId
      );
    }
  } catch {
    if (deps.ledger) {
      return {
        status: 500,
        body: {
          success: false,
          code: "INTERNAL_ERROR",
          error: "Ledger void failed after expense delete"
        }
      };
    }
    throw new Error("Expense delete failed");
  }

  if (!deleted) {
    return {
      status: 404,
      body: { success: false, code: "NOT_FOUND", error: "Expense not found" }
    };
  }

  await logOperatorAuditEvent({
    session: sessionResult.data,
    actionKey: "finance.expense.deleted",
    entityType: "expense",
    entityId: request.expenseId,
    metadata: {}
  });

  return { status: 200, body: { success: true, data: { success: true } } };
}
