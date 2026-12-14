import type {
  CreateMoveOutInput,
  GetLeaseMoveOutOutput,
  LeaseMoveOutView,
  MoveOutDepositContext
} from "@hhousing/api-contracts";
import type {
  FinanceLedgerRepository,
  PaymentRepository,
  TenantLeaseRepository
} from "@hhousing/data-access";
import type { LeaseWithTenantView } from "@hhousing/api-contracts";
import type { Payment } from "@hhousing/domain";
import { logOperatorAuditEvent } from "../audit-log";
import { buildMoveOutProrationSuggestion } from "../finance/move-out-proration";
import { postMoveOutCompletionLedger } from "../finance/post-payment-ledger";

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function buildMoveOutDepositContext(
  lease: LeaseWithTenantView,
  payments: Payment[],
  departureDate?: string | null,
  options?: { ledgerDepositLiability?: number | null }
): MoveOutDepositContext {
  let paidDepositAmount = 0;
  for (const payment of payments) {
    if (payment.paymentKind === "deposit" && payment.status === "paid") {
      paidDepositAmount += payment.amount;
    }
  }

  const leaseDepositAmount = lease.depositAmount;
  // Prefer ledger deposit liability when queried (including 0 — fail closed / empty ledger).
  const suggestedHeldAmount =
    options && "ledgerDepositLiability" in options && options.ledgerDepositLiability != null
      ? Math.max(0, options.ledgerDepositLiability)
      : paidDepositAmount > 0
        ? paidDepositAmount
        : leaseDepositAmount;
  const equivalentMonths =
    lease.monthlyRentAmount > 0
      ? Math.round((suggestedHeldAmount / lease.monthlyRentAmount) * 10) / 10
      : null;

  const prorationEndDate = departureDate ?? lease.endDate ?? getTodayIsoDate();
  const proration = buildMoveOutProrationSuggestion(lease, prorationEndDate);

  return {
    currencyCode: lease.currencyCode,
    paidDepositAmount,
    leaseDepositAmount,
    suggestedHeldAmount,
    equivalentMonths,
    prorationSuggestion: {
      isProrated: proration.isProrated,
      proratedAmount: proration.proratedAmount,
      coveredDayCount: proration.coveredDayCount,
      totalDayCount: proration.totalDayCount,
      label: proration.label
    }
  };
}

export async function buildLeaseMoveOutView(
  lease: LeaseWithTenantView,
  repository: TenantLeaseRepository,
  paymentRepository: PaymentRepository,
  ledger?: FinanceLedgerRepository
): Promise<GetLeaseMoveOutOutput> {
  const [aggregate, payments] = await Promise.all([
    repository.getMoveOutByLeaseId(lease.id, lease.organizationId),
    paymentRepository.listPayments({ organizationId: lease.organizationId, leaseId: lease.id })
  ]);

  const departureDate =
    aggregate?.moveOut.departureEffectiveDate ?? lease.endDate ?? null;

  let ledgerDepositLiability: number | null = null;
  if (ledger) {
    const balance = await ledger.sumDepositLiabilityBalance(
      lease.organizationId,
      lease.id,
      lease.currencyCode
    );
    ledgerDepositLiability = balance?.liabilityBalance ?? 0;
  }

  return {
    moveOut: aggregate?.moveOut ?? null,
    depositContext: buildMoveOutDepositContext(lease, payments, departureDate, {
      ledgerDepositLiability
    })
  };
}

export interface MoveOutLedgerDeps {
  ledger: FinanceLedgerRepository;
  createLedgerPublicId: () => string;
  createdByUserId?: string | null;
}

async function completePlannedMoveOutWithLedger(
  lease: LeaseWithTenantView,
  moveOutId: string,
  depositRefundAmount: number,
  currencyCode: string,
  effectiveDate: string,
  repository: TenantLeaseRepository,
  ledgerDeps?: MoveOutLedgerDeps
) {
  let closure: {
    closureLedgerEventId?: number | null;
    finalizedStatementSnapshot?: unknown | null;
    finalizedStatementHash?: string | null;
  } = {};

  if (ledgerDeps) {
    const snapshot = await postMoveOutCompletionLedger({
      organizationId: lease.organizationId,
      leaseId: lease.id,
      tenantId: lease.tenantId,
      moveOutId,
      depositRefundAmount,
      currencyCode,
      effectiveDate,
      ledger: ledgerDeps.ledger,
      createPublicId: ledgerDeps.createLedgerPublicId,
      createdByUserId: ledgerDeps.createdByUserId ?? null
    });
    closure = {
      closureLedgerEventId: snapshot.closureLedgerEventId,
      finalizedStatementSnapshot: snapshot.snapshot,
      finalizedStatementHash: snapshot.hash
    };
  }

  return repository.applyMoveOutDeparture({
    moveOutId,
    organizationId: lease.organizationId,
    leaseId: lease.id,
    ...closure
  });
}

export async function lazyApplyDueMoveOutsForLease(
  lease: LeaseWithTenantView,
  repository: TenantLeaseRepository,
  ledgerDeps?: MoveOutLedgerDeps
): Promise<void> {
  const today = getTodayIsoDate();
  const aggregate = await repository.getMoveOutByLeaseId(lease.id, lease.organizationId);
  if (!aggregate || aggregate.moveOut.status !== "planned") {
    return;
  }

  if (aggregate.moveOut.departureEffectiveDate <= today) {
    await completePlannedMoveOutWithLedger(
      lease,
      aggregate.moveOut.id,
      aggregate.moveOut.depositRefundAmount ?? 0,
      aggregate.moveOut.currencyCode ?? lease.currencyCode,
      aggregate.moveOut.departureEffectiveDate,
      repository,
      ledgerDeps
    );
  }
}

export async function lazyApplyDueMoveOutsForOrganization(
  organizationId: string,
  repository: TenantLeaseRepository,
  ledgerDeps?: MoveOutLedgerDeps
): Promise<void> {
  const today = getTodayIsoDate();
  const items = await repository.listMoveOutsByOrganization(organizationId);

  for (const item of items) {
    if (item.status !== "planned" || item.departureEffectiveDate > today) {
      continue;
    }

    const lease = await repository.getLeaseById(item.leaseId, organizationId);
    if (!lease) {
      continue;
    }

    await completePlannedMoveOutWithLedger(
      lease,
      item.moveOutId,
      item.depositRefundAmount ?? 0,
      item.currencyCode ?? lease.currencyCode,
      item.departureEffectiveDate,
      repository,
      ledgerDeps
    );
  }
}

export async function createLeaseMoveOut(
  lease: LeaseWithTenantView,
  input: CreateMoveOutInput,
  initiatedByUserId: string,
  actorMemberId: string | null,
  repository: TenantLeaseRepository,
  createId: (prefix: string) => string,
  ledgerDeps?: MoveOutLedgerDeps
): Promise<LeaseMoveOutView> {
  if (lease.status !== "active") {
    throw new Error("LEASE_NOT_ACTIVE");
  }

  const existing = await repository.getMoveOutByLeaseId(lease.id, lease.organizationId);
  if (existing?.moveOut.status === "completed" || existing?.moveOut.status === "closed") {
    throw new Error("MOVE_OUT_ALREADY_COMPLETED");
  }
  if (existing?.moveOut.status === "planned") {
    throw new Error("MOVE_OUT_ALREADY_PLANNED");
  }

  const today = getTodayIsoDate();
  const status = input.departureEffectiveDate <= today ? "completed" : "planned";
  const depositRefundAmount = Math.max(0, input.depositHeldAmount - input.depositRetentionAmount);
  const moveOutId = createId("mvo");

  let closure: {
    closureLedgerEventId?: number | null;
    finalizedStatementSnapshot?: unknown | null;
    finalizedStatementHash?: string | null;
  } = {};

  if (status === "completed" && ledgerDeps) {
    // Retention is NOT posted as rent_charge in this slice (Phase 3 / settlement follow-up).
    const snapshot = await postMoveOutCompletionLedger({
      organizationId: lease.organizationId,
      leaseId: lease.id,
      tenantId: lease.tenantId,
      moveOutId,
      depositRefundAmount,
      currencyCode: input.currencyCode,
      effectiveDate: input.departureEffectiveDate,
      ledger: ledgerDeps.ledger,
      createPublicId: ledgerDeps.createLedgerPublicId,
      createdByUserId: ledgerDeps.createdByUserId ?? initiatedByUserId
    });
    closure = {
      closureLedgerEventId: snapshot.closureLedgerEventId,
      finalizedStatementSnapshot: snapshot.snapshot,
      finalizedStatementHash: snapshot.hash
    };
  }

  const moveOut = await repository.createSimpleMoveOut({
    id: moveOutId,
    organizationId: lease.organizationId,
    leaseId: lease.id,
    initiatedByUserId,
    leaseEndDate: input.leaseEndDate,
    departureEffectiveDate: input.departureEffectiveDate,
    endedBy: input.endedBy,
    reasonCode: input.reasonCode ?? null,
    reasonNote: input.reasonNote ?? null,
    status,
    depositHeldAmount: input.depositHeldAmount,
    depositAmountOverridden: input.depositAmountOverridden,
    depositDisposition: input.depositDisposition,
    depositRetentionAmount: input.depositRetentionAmount,
    depositRetentionReasonCode: input.depositRetentionReasonCode ?? null,
    depositRetentionNote: input.depositRetentionNote ?? null,
    depositRefundAmount,
    currencyCode: input.currencyCode,
    ...closure
  });

  await logOperatorAuditEvent({
    organizationId: lease.organizationId,
    actorMemberId,
    actionKey: "operations.lease.move_out_created",
    entityType: "move_out",
    entityId: moveOut.id,
    metadata: {
      leaseId: lease.id,
      status: moveOut.status,
      departureEffectiveDate: moveOut.departureEffectiveDate,
      depositRefundAmount
    }
  });

  const proration = buildMoveOutProrationSuggestion(lease, input.departureEffectiveDate);

  return {
    moveOut,
    depositContext: {
      currencyCode: input.currencyCode,
      paidDepositAmount: input.depositHeldAmount,
      leaseDepositAmount: lease.depositAmount,
      suggestedHeldAmount: input.depositHeldAmount,
      equivalentMonths: null,
      prorationSuggestion: {
        isProrated: proration.isProrated,
        proratedAmount: proration.proratedAmount,
        coveredDayCount: proration.coveredDayCount,
        totalDayCount: proration.totalDayCount,
        label: proration.label
      }
    }
  };
}

export async function confirmLeaseMoveOutDeparture(
  lease: LeaseWithTenantView,
  actorMemberId: string | null,
  repository: TenantLeaseRepository,
  ledgerDeps?: MoveOutLedgerDeps
): Promise<LeaseMoveOutView> {
  const aggregate = await repository.getMoveOutByLeaseId(lease.id, lease.organizationId);
  if (!aggregate || aggregate.moveOut.status !== "planned") {
    throw new Error("MOVE_OUT_NOT_PLANNED");
  }

  const moveOut = await completePlannedMoveOutWithLedger(
    lease,
    aggregate.moveOut.id,
    aggregate.moveOut.depositRefundAmount ?? 0,
    aggregate.moveOut.currencyCode ?? lease.currencyCode,
    aggregate.moveOut.departureEffectiveDate,
    repository,
    ledgerDeps
  );

  if (!moveOut) {
    throw new Error("MOVE_OUT_APPLY_FAILED");
  }

  await logOperatorAuditEvent({
    organizationId: lease.organizationId,
    actorMemberId,
    actionKey: "operations.lease.move_out_confirmed",
    entityType: "move_out",
    entityId: moveOut.id,
    metadata: { leaseId: lease.id }
  });

  const proration = buildMoveOutProrationSuggestion(
    lease,
    moveOut.departureEffectiveDate
  );

  return {
    moveOut,
    depositContext: {
      currencyCode: moveOut.currencyCode ?? lease.currencyCode,
      paidDepositAmount: moveOut.depositHeldAmount ?? 0,
      leaseDepositAmount: lease.depositAmount,
      suggestedHeldAmount: moveOut.depositHeldAmount ?? 0,
      equivalentMonths: null,
      prorationSuggestion: {
        isProrated: proration.isProrated,
        proratedAmount: proration.proratedAmount,
        coveredDayCount: proration.coveredDayCount,
        totalDayCount: proration.totalDayCount,
        label: proration.label
      }
    }
  };
}

export async function cancelLeaseMoveOut(
  lease: LeaseWithTenantView,
  actorMemberId: string | null,
  repository: TenantLeaseRepository
): Promise<LeaseMoveOutView> {
  const aggregate = await repository.getMoveOutByLeaseId(lease.id, lease.organizationId);
  if (!aggregate || aggregate.moveOut.status !== "planned") {
    throw new Error("MOVE_OUT_NOT_PLANNED");
  }

  const moveOut = await repository.cancelMoveOut({
    moveOutId: aggregate.moveOut.id,
    organizationId: lease.organizationId
  });

  if (!moveOut) {
    throw new Error("MOVE_OUT_CANCEL_FAILED");
  }

  await logOperatorAuditEvent({
    organizationId: lease.organizationId,
    actorMemberId,
    actionKey: "operations.lease.move_out_cancelled",
    entityType: "move_out",
    entityId: moveOut.id,
    metadata: { leaseId: lease.id }
  });

  const proration = buildMoveOutProrationSuggestion(
    lease,
    moveOut.departureEffectiveDate
  );

  return {
    moveOut,
    depositContext: {
      currencyCode: moveOut.currencyCode ?? lease.currencyCode,
      paidDepositAmount: moveOut.depositHeldAmount ?? 0,
      leaseDepositAmount: lease.depositAmount,
      suggestedHeldAmount: moveOut.depositHeldAmount ?? 0,
      equivalentMonths: null,
      prorationSuggestion: {
        isProrated: proration.isProrated,
        proratedAmount: proration.proratedAmount,
        coveredDayCount: proration.coveredDayCount,
        totalDayCount: proration.totalDayCount,
        label: proration.label
      }
    }
  };
}
