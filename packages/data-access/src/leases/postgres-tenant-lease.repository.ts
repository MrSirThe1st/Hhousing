import { Pool, type PoolClient, type QueryResultRow } from "pg";
import { getSharedPool } from "../pg-pool";
import type {
  Lease,
  LeaseChargeFrequency,
  LeaseChargeTemplate,
  LeaseChargeType,
  LeaseEconomicTerm,
  LeaseSigningMethod,
  LeaseMoveInMode,
  MoveOut,
  MoveOutCharge,
  MoveOutInspection,
  Tenant
} from "@hhousing/domain";
import type { LeaseWithTenantView } from "@hhousing/api-contracts";
import { readDatabaseEnv, type DatabaseEnvSource } from "../database/database-env";
import { normalizeTenantPhoneNumber } from "../phone/normalize-phone";
import type {
  AmendLeaseEconomicsRecordInput,
  AmendLeaseEconomicsRecordOutput,
  CreateLeaseChargeRecordInput,
  CreateTenantRecordInput,
  CreateLeaseRecordInput,
  MoveOutAggregateRecord,
  MoveOutListItem,
  ReplaceMoveOutChargeRecordInput,
  CloseMoveOutRecordInput,
  CreateSimpleMoveOutRecordInput,
  CreateTenantInvitationRecordInput,
  TenantInvitationPreviewRecord,
  TenantInvitationRecord,
  UpdateTenantRecordInput,
  UpdateTenantMobileProfileInput,
  UpdateLeaseRecordInput,
  UpsertMoveOutInspectionRecordInput,
  UpsertMoveOutRecordInput,
  TenantLeaseRepository
} from "./tenant-lease-record.types";

interface LeaseEconomicTermRow extends QueryResultRow {
  id: string;
  organization_id: string;
  lease_id: string;
  effective_date: string | Date;
  monthly_rent_amount: string | number;
  currency_code: string;
  created_by_user_id: string | null;
  created_at: Date | string;
  note: string | null;
}

interface TenantRow extends QueryResultRow {
  id: string;
  organization_id: string;
  auth_user_id: string | null;
  full_name: string;
  email: string | null;
  phone: string | null;
  whatsapp_number: string | null;
  whatsapp_opt_in: boolean;
  date_of_birth: string | Date | null;
  photo_url: string | null;
  employment_status: string | null;
  job_title: string | null;
  monthly_income: string | number | null;
  number_of_occupants: number | null;
  account_status?: "active" | "pending_deletion" | "deleted";
  deletion_requested_at?: Date | string | null;
  deleted_at?: Date | string | null;
  created_at: Date | string;
}

const TENANT_COLUMNS = `id, organization_id, auth_user_id, full_name, email, phone, whatsapp_number, whatsapp_opt_in, date_of_birth, photo_url, employment_status, job_title, monthly_income, number_of_occupants, account_status, deletion_requested_at, deleted_at, created_at`;

interface LeaseRow extends QueryResultRow {
  id: string;
  organization_id: string;
  unit_id: string;
  tenant_id: string;
  start_date: string | Date;
  end_date: string | Date | null;
  monthly_rent_amount: string | number;
  currency_code: string;
  term_type: "fixed" | "month_to_month";
  fixed_term_months: number | null;
  auto_renew_to_monthly: boolean;
  payment_frequency: "monthly" | "quarterly" | "annually";
  payment_start_date: string | Date;
  due_day_of_month: number;
  deposit_amount: string | number;
  move_in_mode: LeaseMoveInMode;
  deposit_settled_externally: boolean;
  deposit_settled_note: string | null;
  status: "active" | "ended" | "pending";
  signed_at: string | Date | null;
  signing_method: LeaseSigningMethod | null;
  activated_at: Date | string | null;
  created_at: Date | string;
}

interface LeaseChargeRow extends QueryResultRow {
  id: string;
  organization_id?: string;
  lease_id?: string;
  label?: string;
  charge_type?: string;
  amount?: string | number;
  currency_code?: string;
  frequency?: string;
  start_date?: string | Date;
  end_date?: string | Date | null;
  created_at?: string | Date;
}

interface LeaseWithTenantRow extends LeaseRow {
  tenant_full_name: string;
  tenant_email: string | null;
}

interface TenantInvitationRow extends QueryResultRow {
  id: string;
  tenant_id: string;
  organization_id: string;
  email: string;
  expires_at: Date | string;
  used_at: Date | string | null;
  revoked_at: Date | string | null;
  created_at: Date | string;
}

interface TenantInvitationPreviewRow extends QueryResultRow {
  invitation_id: string;
  tenant_id: string;
  organization_id: string;
  organization_name: string;
  tenant_full_name: string;
  tenant_email: string;
  tenant_phone: string | null;
  lease_id: string | null;
  unit_id: string | null;
  lease_start_date: string | Date | null;
  lease_end_date: string | Date | null;
  monthly_rent_amount: string | number | null;
  currency_code: string | null;
  expires_at: Date | string;
}

interface MoveOutListRow extends QueryResultRow {
  move_out_id: string;
  lease_id: string;
  move_out_date: string | Date;
  departure_effective_date: string | Date;
  lease_end_date: string | Date;
  reason: string | null;
  status: MoveOut["status"];
  deposit_refund_amount: string | number | null;
  currency_code: string | null;
  tenant_full_name: string;
  property_name: string | null;
  unit_label: string | null;
  updated_at: Date | string;
}

interface MoveOutRow extends QueryResultRow {
  id: string;
  organization_id: string;
  lease_id: string;
  initiated_by_user_id: string | null;
  move_out_date: string | Date;
  lease_end_date: string | Date | null;
  departure_effective_date: string | Date | null;
  ended_by: MoveOut["endedBy"];
  reason_code: MoveOut["reasonCode"];
  reason_note: string | null;
  reason: string | null;
  status: MoveOut["status"];
  deposit_held_amount: string | number | null;
  deposit_amount_overridden: boolean | null;
  deposit_disposition: MoveOut["depositDisposition"];
  deposit_retention_amount: string | number | null;
  deposit_retention_reason_code: MoveOut["depositRetentionReasonCode"];
  deposit_retention_note: string | null;
  deposit_refund_amount: string | number | null;
  currency_code: string | null;
  closure_ledger_event_id: number | null;
  finalized_statement_snapshot: unknown | null;
  finalized_statement_hash: string | null;
  confirmed_at: Date | string | null;
  closed_at: Date | string | null;
  completed_at: Date | string | null;
  cancelled_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface MoveOutChargeRow extends QueryResultRow {
  id: string;
  move_out_id: string;
  organization_id: string;
  charge_type: "unpaid_rent" | "prorated_rent" | "fee" | "damage" | "cleaning" | "penalty" | "deposit_deduction" | "credit";
  amount: string | number;
  currency_code: string;
  note: string | null;
  source_reference_type: string | null;
  source_reference_id: string | null;
  created_at: Date | string;
}

interface MoveOutInspectionRow extends QueryResultRow {
  id: string;
  move_out_id: string;
  organization_id: string;
  checklist_snapshot: unknown;
  notes: string | null;
  photo_document_ids: unknown;
  inspected_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface TenantLeaseQueryable {
  query<Row extends QueryResultRow>(
    text: string,
    values?: readonly unknown[]
  ): Promise<{ rows: Row[]; rowCount?: number | null }>;
}

interface TransactionCapableClient extends TenantLeaseQueryable {
  connect?: () => Promise<PoolClient>;
}

const poolCache = new Map<string, Pool>();

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

function toNumber(value: string | number): number {
  return typeof value === "number" ? value : Number(value);
}

function toIsoDate(value: string | Date): string {
  if (value instanceof Date) {
    return value.toISOString().substring(0, 10);
  }
  return value.substring(0, 10);
}

function mapTenant(row: TenantRow): Tenant {
  return {
    id: row.id,
    organizationId: row.organization_id,
    authUserId: row.auth_user_id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    whatsappNumber: row.whatsapp_number,
    whatsappOptIn: row.whatsapp_opt_in,
    dateOfBirth: row.date_of_birth ? toIsoDate(row.date_of_birth) : null,
    photoUrl: row.photo_url,
    employmentStatus: row.employment_status ?? null,
    jobTitle: row.job_title ?? null,
    monthlyIncome: row.monthly_income === null || row.monthly_income === undefined ? null : Number(row.monthly_income),
    numberOfOccupants: row.number_of_occupants ?? null,
    accountStatus: row.account_status ?? "active",
    deletionRequestedAtIso: row.deletion_requested_at ? toIso(row.deletion_requested_at) : null,
    deletedAtIso: row.deleted_at ? toIso(row.deleted_at) : null,
    createdAtIso: toIso(row.created_at)
  };
}

function mapLeaseEconomicTerm(row: LeaseEconomicTermRow): LeaseEconomicTerm {
  return {
    id: row.id,
    organizationId: row.organization_id,
    leaseId: row.lease_id,
    effectiveDate: toIsoDate(row.effective_date),
    monthlyRentAmount: toNumber(row.monthly_rent_amount),
    currencyCode: row.currency_code,
    createdByUserId: row.created_by_user_id,
    createdAtIso: toIso(row.created_at),
    note: row.note
  };
}

function isLeaseEconomicTermsSchemaMissing(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    /lease_economic_terms/i.test(message)
    && (/does not exist/i.test(message) || /undefined_table/i.test(message))
  ) || /relation ["']?public\.lease_economic_terms["']? does not exist/i.test(message);
}

function mapLease(row: LeaseRow): Lease {
  return {
    id: row.id,
    organizationId: row.organization_id,
    unitId: row.unit_id,
    tenantId: row.tenant_id,
    startDate: toIsoDate(row.start_date),
    endDate: row.end_date ? toIsoDate(row.end_date) : null,
    monthlyRentAmount: toNumber(row.monthly_rent_amount),
    currencyCode: row.currency_code,
    termType: row.term_type,
    fixedTermMonths: row.fixed_term_months,
    autoRenewToMonthly: row.auto_renew_to_monthly,
    paymentFrequency: row.payment_frequency,
    paymentStartDate: toIsoDate(row.payment_start_date),
    dueDayOfMonth: row.due_day_of_month,
    depositAmount: toNumber(row.deposit_amount),
    moveInMode: row.move_in_mode,
    depositSettledExternally: row.deposit_settled_externally,
    depositSettledNote: row.deposit_settled_note,
    status: row.status,
    signedAt: row.signed_at ? toIsoDate(row.signed_at) : null,
    signingMethod: row.signing_method,
    activatedAtIso: row.activated_at ? toIso(row.activated_at) : null,
    createdAtIso: toIso(row.created_at)
  };
}

function mapLeaseChargeTemplate(row: LeaseChargeRow): LeaseChargeTemplate {
  return {
    id: row.id,
    organizationId: row.organization_id ?? "",
    leaseId: row.lease_id ?? "",
    label: row.label ?? "",
    chargeType: (row.charge_type ?? "other") as LeaseChargeType,
    amount: toNumber(row.amount ?? 0),
    currencyCode: row.currency_code ?? "",
    frequency: (row.frequency ?? "one_time") as LeaseChargeFrequency,
    startDate: toIsoDate(row.start_date ?? new Date(0)),
    endDate: row.end_date ? toIsoDate(row.end_date) : null,
    createdAtIso: toIso(row.created_at ?? new Date(0))
  };
}

function mapLeaseWithTenant(row: LeaseWithTenantRow): LeaseWithTenantView {
  return {
    ...mapLease(row),
    tenantFullName: row.tenant_full_name,
    tenantEmail: row.tenant_email
  };
}

function mapTenantInvitation(row: TenantInvitationRow): TenantInvitationRecord {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    organizationId: row.organization_id,
    email: row.email,
    expiresAtIso: toIso(row.expires_at),
    usedAtIso: row.used_at ? toIso(row.used_at) : null,
    revokedAtIso: row.revoked_at ? toIso(row.revoked_at) : null,
    createdAtIso: toIso(row.created_at)
  };
}

function mapTenantInvitationPreview(row: TenantInvitationPreviewRow): TenantInvitationPreviewRecord {
  return {
    invitationId: row.invitation_id,
    tenantId: row.tenant_id,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    tenantFullName: row.tenant_full_name,
    tenantEmail: row.tenant_email,
    tenantPhone: row.tenant_phone,
    leaseId: row.lease_id,
    unitId: row.unit_id,
    leaseStartDate: row.lease_start_date ? toIsoDate(row.lease_start_date) : null,
    leaseEndDate: row.lease_end_date ? toIsoDate(row.lease_end_date) : null,
    monthlyRentAmount:
      row.monthly_rent_amount === null ? null : toNumber(row.monthly_rent_amount),
    currencyCode: row.currency_code,
    expiresAtIso: toIso(row.expires_at)
  };
}

function mapMoveOut(row: MoveOutRow): MoveOut {
  const moveOutDate = toIsoDate(row.move_out_date);
  const departureEffectiveDate = row.departure_effective_date
    ? toIsoDate(row.departure_effective_date)
    : moveOutDate;
  const leaseEndDate = row.lease_end_date ? toIsoDate(row.lease_end_date) : departureEffectiveDate;

  return {
    id: row.id,
    organizationId: row.organization_id,
    leaseId: row.lease_id,
    initiatedByUserId: row.initiated_by_user_id,
    moveOutDate,
    leaseEndDate,
    departureEffectiveDate,
    endedBy: row.ended_by ?? null,
    reasonCode: row.reason_code ?? null,
    reasonNote: row.reason_note ?? null,
    reason: row.reason,
    status: row.status,
    depositHeldAmount: row.deposit_held_amount === null || row.deposit_held_amount === undefined
      ? null
      : toNumber(row.deposit_held_amount),
    depositAmountOverridden: row.deposit_amount_overridden === true,
    depositDisposition: row.deposit_disposition ?? null,
    depositRetentionAmount: row.deposit_retention_amount === null || row.deposit_retention_amount === undefined
      ? 0
      : toNumber(row.deposit_retention_amount),
    depositRetentionReasonCode: row.deposit_retention_reason_code ?? null,
    depositRetentionNote: row.deposit_retention_note ?? null,
    depositRefundAmount: row.deposit_refund_amount === null || row.deposit_refund_amount === undefined
      ? null
      : toNumber(row.deposit_refund_amount),
    currencyCode: row.currency_code ?? null,
    closureLedgerEventId: row.closure_ledger_event_id,
    finalizedStatementSnapshot: row.finalized_statement_snapshot,
    finalizedStatementHash: row.finalized_statement_hash,
    confirmedAtIso: row.confirmed_at ? toIso(row.confirmed_at) : null,
    closedAtIso: row.closed_at ? toIso(row.closed_at) : null,
    completedAtIso: row.completed_at ? toIso(row.completed_at) : null,
    cancelledAtIso: row.cancelled_at ? toIso(row.cancelled_at) : null,
    createdAtIso: toIso(row.created_at),
    updatedAtIso: toIso(row.updated_at)
  };
}

function mapMoveOutCharge(row: MoveOutChargeRow): MoveOutCharge {
  return {
    id: row.id,
    moveOutId: row.move_out_id,
    organizationId: row.organization_id,
    chargeType: row.charge_type,
    amount: toNumber(row.amount),
    currencyCode: row.currency_code,
    note: row.note,
    sourceReferenceType: row.source_reference_type,
    sourceReferenceId: row.source_reference_id,
    createdAtIso: toIso(row.created_at)
  };
}

function mapMoveOutInspection(row: MoveOutInspectionRow): MoveOutInspection {
  const checklistSnapshot = Array.isArray(row.checklist_snapshot)
    ? row.checklist_snapshot
      .filter((value): value is { id: string; label: string; isChecked: boolean; note?: string | null } => (
        typeof value === "object"
        && value !== null
        && typeof (value as { id?: unknown }).id === "string"
        && typeof (value as { label?: unknown }).label === "string"
        && typeof (value as { isChecked?: unknown }).isChecked === "boolean"
      ))
      .map((value) => ({
        id: value.id,
        label: value.label,
        isChecked: value.isChecked,
        note: typeof value.note === "string" ? value.note : null
      }))
    : [];
  const photoDocumentIds = Array.isArray(row.photo_document_ids)
    ? row.photo_document_ids.filter((value): value is string => typeof value === "string")
    : [];

  return {
    id: row.id,
    moveOutId: row.move_out_id,
    organizationId: row.organization_id,
    checklistSnapshot,
    notes: row.notes,
    photoDocumentIds,
    inspectedAtIso: row.inspected_at ? toIso(row.inspected_at) : null,
    createdAtIso: toIso(row.created_at),
    updatedAtIso: toIso(row.updated_at)
  };
}


async function withTransaction<T>(
  databaseClient: TransactionCapableClient,
  operation: (queryable: TenantLeaseQueryable) => Promise<T>
): Promise<T> {
  // Pool has connect(). A checked-out PoolClient also has connect() from pg.Client
  // and release(). Joining that client keeps lease writes inside the caller transaction.
  const release = (databaseClient as { release?: unknown }).release;
  if (typeof databaseClient.connect !== "function" || typeof release === "function") {
    return operation(databaseClient);
  }

  const connection = await databaseClient.connect();

  try {
    await connection.query("begin");
    const result = await operation(connection);
    await connection.query("commit");
    return result;
  } catch (error) {
    await connection.query("rollback");
    throw error;
  } finally {
    connection.release();
  }
}

export function createPostgresTenantLeaseRepository(
  client: TenantLeaseQueryable
): TenantLeaseRepository {
  const transactionCapableClient = client as TransactionCapableClient;

  const repository: TenantLeaseRepository = {
    async createTenant(input: CreateTenantRecordInput): Promise<Tenant> {
      const phoneNormalized = input.phone ? normalizeTenantPhoneNumber(input.phone) : null;
      const result = await client.query<TenantRow>(
        `insert into tenants (
           id, organization_id, auth_user_id, full_name, email, phone, phone_normalized,
           date_of_birth, photo_url, employment_status, job_title, monthly_income, number_of_occupants
         )
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         returning ${TENANT_COLUMNS}`,
        [
          input.id,
          input.organizationId,
          input.authUserId,
          input.fullName,
          input.email,
          input.phone,
          phoneNormalized,
          input.dateOfBirth,
          input.photoUrl,
          input.employmentStatus,
          input.jobTitle,
          input.monthlyIncome,
          input.numberOfOccupants
        ]
      );
      return mapTenant(result.rows[0]);
    },

    async revokeActiveTenantInvitations(tenantId: string, organizationId: string): Promise<void> {
      await client.query(
        `update tenant_invitations
         set revoked_at = now()
         where tenant_id = $1
           and organization_id = $2
           and used_at is null
           and revoked_at is null`,
        [tenantId, organizationId]
      );
    },

    async createTenantInvitation(input: CreateTenantInvitationRecordInput): Promise<TenantInvitationRecord> {
      const result = await client.query<TenantInvitationRow>(
        `insert into tenant_invitations (
           id,
           tenant_id,
           organization_id,
           email,
           token_hash,
           expires_at,
           created_by_user_id
         )
         values ($1, $2, $3, $4, $5, $6::timestamptz, $7)
         returning id, tenant_id, organization_id, email, expires_at, used_at, revoked_at, created_at`,
        [
          input.id,
          input.tenantId,
          input.organizationId,
          input.email,
          input.tokenHash,
          input.expiresAtIso,
          input.createdByUserId
        ]
      );

      return mapTenantInvitation(result.rows[0]);
    },

    async getTenantInvitationPreviewByTokenHash(tokenHash: string): Promise<TenantInvitationPreviewRecord | null> {
      const result = await client.query<TenantInvitationPreviewRow>(
        `select
           invitation.id as invitation_id,
           tenant.id as tenant_id,
           tenant.organization_id,
           organization.name as organization_name,
           tenant.full_name as tenant_full_name,
           invitation.email as tenant_email,
           tenant.phone as tenant_phone,
           lease.id as lease_id,
           lease.unit_id,
           lease.start_date as lease_start_date,
           lease.end_date as lease_end_date,
           lease.monthly_rent_amount,
           lease.currency_code,
           invitation.expires_at
         from tenant_invitations invitation
         join tenants tenant on tenant.id = invitation.tenant_id
         join organizations organization on organization.id = invitation.organization_id
         left join lateral (
           select
             l.id,
             l.unit_id,
             l.start_date,
             l.end_date,
             l.monthly_rent_amount,
             l.currency_code
           from leases l
           where l.tenant_id = tenant.id
             and l.organization_id = tenant.organization_id
             and l.status in ('active', 'pending')
           order by
             case when l.status = 'active' then 0 else 1 end,
             l.start_date desc
           limit 1
         ) lease on true
         where invitation.token_hash = $1
           and invitation.used_at is null
           and invitation.revoked_at is null
           and invitation.expires_at > now()`,
        [tokenHash]
      );

      return result.rows[0] ? mapTenantInvitationPreview(result.rows[0]) : null;
    },

    async markTenantInvitationUsed(invitationId: string): Promise<void> {
      await client.query(
        `update tenant_invitations
         set used_at = now()
         where id = $1`,
        [invitationId]
      );
    },

    async linkTenantAuthUser(
      tenantId: string,
      organizationId: string,
      authUserId: string,
      phone: string | null
    ): Promise<Tenant | null> {
      const phoneNormalized = phone ? normalizeTenantPhoneNumber(phone) : null;
      const result = await client.query<TenantRow>(
        `update tenants
         set auth_user_id = $1,
             phone = coalesce($2, phone),
             phone_normalized = coalesce($3, phone_normalized)
         where id = $4 and organization_id = $5 and auth_user_id is null
           and account_status = 'active'
         returning ${TENANT_COLUMNS}`,
        [authUserId, phone, phoneNormalized, tenantId, organizationId]
      );

      return result.rows[0] ? mapTenant(result.rows[0]) : null;
    },

    async createLease(input: CreateLeaseRecordInput): Promise<Lease> {
      return withTransaction(transactionCapableClient, async (queryable) => {
        const result = await queryable.query<LeaseRow>(
          `with created_lease as (
             insert into leases (
               id, organization_id, unit_id, tenant_id,
               start_date, end_date, monthly_rent_amount, currency_code,
               term_type, fixed_term_months, auto_renew_to_monthly,
               payment_frequency, payment_start_date, due_day_of_month, deposit_amount,
               move_in_mode, deposit_settled_externally, deposit_settled_note,
               status, signed_at, signing_method, activated_at
             )
             select
               $1, $2, $3, $4, $5::date, $6::date, $7, $8, $9, $10, $11, $12, $13::date, $14, $15,
               $17, $18, $19,
               $16,
               case when $16 = 'active' then $20::date else null end,
               case when $16 = 'active' then $21 else null end,
               case when $16 = 'active' then now() else null end
             from units u
             where u.id = $3
               and u.organization_id = $2
               and (
                 u.status = 'vacant'
                 or ($17 = 'existing_tenant' and u.status = 'occupied')
               )
               and not exists (
                 select 1
                 from leases l2
                 where l2.unit_id = $3
                   and l2.organization_id = $2
                   and l2.status = 'active'
               )
             returning
               id, organization_id, unit_id, tenant_id,
               start_date, end_date, monthly_rent_amount, currency_code,
               term_type, fixed_term_months, auto_renew_to_monthly,
               payment_frequency, payment_start_date, due_day_of_month, deposit_amount,
               move_in_mode, deposit_settled_externally, deposit_settled_note,
               status, signed_at, signing_method, activated_at, created_at
           ), updated_unit as (
             update units
             set status = 'occupied'
             where id = $3
               and organization_id = $2
               and $16 = 'active'
               and exists (select 1 from created_lease)
             returning id
           ), updated_listing as (
             update listings
             set status = 'draft',
                 published_at = null
             where unit_id = $3
               and organization_id = $2
               and $16 = 'active'
               and exists (select 1 from created_lease)
             returning id
           )
           select
             id, organization_id, unit_id, tenant_id,
             start_date, end_date, monthly_rent_amount, currency_code,
             term_type, fixed_term_months, auto_renew_to_monthly,
             payment_frequency, payment_start_date, due_day_of_month, deposit_amount,
             move_in_mode, deposit_settled_externally, deposit_settled_note,
             status, signed_at, signing_method, activated_at, created_at
           from created_lease`,
          [
            input.id,
            input.organizationId,
            input.unitId,
            input.tenantId,
            input.startDate,
            input.endDate,
            input.monthlyRentAmount,
            input.currencyCode,
            input.termType,
            input.fixedTermMonths,
            input.autoRenewToMonthly,
            input.paymentFrequency,
            input.paymentStartDate,
            input.dueDayOfMonth,
            input.depositAmount,
            input.status,
            input.moveInMode,
            input.depositSettledExternally,
            input.depositSettledNote,
            input.signedAt ?? input.startDate,
            input.signingMethod ?? "physical"
          ]
        );

        if (!result.rows[0]) {
          throw new Error("UNIT_NOT_AVAILABLE");
        }

        for (const charge of input.charges) {
          await queryable.query<LeaseChargeRow>(
            `insert into lease_charge_templates (
               id, organization_id, lease_id, label, charge_type,
               amount, currency_code, frequency, start_date, end_date
             ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
            [
              charge.id,
              charge.organizationId,
              input.id,
              charge.label,
              charge.chargeType,
              charge.amount,
              charge.currencyCode,
              charge.frequency,
              charge.startDate,
              charge.endDate
            ]
          );
        }

        return mapLease(result.rows[0]);
      });
    },

    async listLeasesByOrganization(organizationId: string, options?: { limit?: number }): Promise<LeaseWithTenantView[]> {
      const page = await repository.listLeasesPage({
        organizationId,
        status: null,
        limit: options?.limit ?? 50,
        cursor: null
      });
      return page.leases;
    },

    async listLeasesPage(input: {
      organizationId: string;
      status?: string | null;
      limit: number;
      cursor?: string | null;
    }): Promise<{ leases: LeaseWithTenantView[]; nextCursor: string | null }> {
      const limit = Math.min(Math.max(1, Math.floor(input.limit || 50)), 50);
      const conditions = ["l.organization_id = $1"];
      const values: unknown[] = [input.organizationId];
      let idx = 2;
      if (input.status) {
        conditions.push(`l.status = $${idx++}`);
        values.push(input.status);
      }
      if (input.cursor) {
        const [createdAt, id] = input.cursor.split("|");
        if (createdAt && id) {
          conditions.push(`(l.created_at, l.id) < ($${idx++}::timestamptz, $${idx++})`);
          values.push(createdAt, id);
        }
      }
      values.push(limit + 1);
      const result = await client.query<LeaseWithTenantRow>(
        `select
           l.id, l.organization_id, l.unit_id, l.tenant_id,
            l.start_date, l.end_date, l.monthly_rent_amount, l.currency_code,
            l.term_type, l.fixed_term_months, l.auto_renew_to_monthly,
            l.payment_frequency, l.payment_start_date, l.due_day_of_month, l.deposit_amount,
            l.move_in_mode, l.deposit_settled_externally, l.deposit_settled_note,
            l.status, l.signed_at, l.signing_method, l.activated_at, l.created_at,
           t.full_name  as tenant_full_name,
           t.email      as tenant_email
         from leases l
         join tenants t on t.id = l.tenant_id
         where ${conditions.join(" and ")}
         order by l.created_at desc, l.id desc
         limit $${idx}`,
        values
      );
      const hasMore = result.rows.length > limit;
      const rows = hasMore ? result.rows.slice(0, limit) : result.rows;
      const last = rows[rows.length - 1];
      return {
        leases: rows.map(mapLeaseWithTenant),
        nextCursor: hasMore && last ? `${toIso(last.created_at)}|${last.id}` : null
      };
    },

    async getLeaseStatusCounts(organizationId: string): Promise<{
      total: number;
      active: number;
      pending: number;
      ended: number;
    }> {
      const result = await client.query<{
        total: string | number;
        active: string | number;
        pending: string | number;
        ended: string | number;
      }>(
        `select
           count(*)::int as total,
           count(*) filter (where status = 'active')::int as active,
           count(*) filter (where status = 'pending')::int as pending,
           count(*) filter (where status = 'ended')::int as ended
         from leases
         where organization_id = $1`,
        [organizationId]
      );
      const row = result.rows[0];
      return {
        total: Number(row?.total ?? 0),
        active: Number(row?.active ?? 0),
        pending: Number(row?.pending ?? 0),
        ended: Number(row?.ended ?? 0)
      };
    },


    async listLeasesByOrganizationAndUnitIds(
      organizationId: string,
      unitIds: string[]
    ): Promise<LeaseWithTenantView[]> {
      if (unitIds.length === 0) {
        return [];
      }

      const result = await client.query<LeaseWithTenantRow>(
        `select
           l.id, l.organization_id, l.unit_id, l.tenant_id,
           l.start_date, l.end_date, l.monthly_rent_amount, l.currency_code,
           l.term_type, l.fixed_term_months, l.auto_renew_to_monthly,
           l.payment_frequency, l.payment_start_date, l.due_day_of_month, l.deposit_amount,
           l.move_in_mode, l.deposit_settled_externally, l.deposit_settled_note,
           l.status, l.signed_at, l.signing_method, l.activated_at, l.created_at,
           t.full_name  as tenant_full_name,
           t.email      as tenant_email
         from leases l
         join tenants t on t.id = l.tenant_id
         where l.organization_id = $1
           and l.unit_id = any($2::text[])
         order by l.created_at desc`,
        [organizationId, unitIds]
      );

      return result.rows.map(mapLeaseWithTenant);
    },

    async getDashboardLeaseSnapshot(
      organizationId: string,
      todayIsoDate: string,
      withinDays: number,
      limit: number
    ): Promise<{
      activeTenantCount: number;
      endingSoonCount: number;
      nextEndDate: string | null;
      endingSoon: Array<{
        id: string;
        tenantFullName: string;
        endDate: string;
        daysUntil: number;
      }>;
    }> {
      const result = await client.query<{
        active_tenant_count: string | number;
        ending_soon_count: string | number;
        next_end_date: string | Date | null;
        id: string | null;
        tenant_full_name: string | null;
        end_date: string | Date | null;
        days_until: string | number | null;
      }>(
        `with stats as (
           select
             (select count(distinct tenant_id)::int
              from leases
              where organization_id = $1 and status = 'active') as active_tenant_count,
             (select count(*)::int
              from leases
              where organization_id = $1
                and status = 'active'
                and end_date is not null
                and end_date >= $2::date
                and end_date <= ($2::date + $3::int)) as ending_soon_count,
             (select min(end_date)
              from leases
              where organization_id = $1
                and status = 'active'
                and end_date is not null
                and end_date >= $2::date
                and end_date <= ($2::date + $3::int)) as next_end_date
         ),
         ending as (
           select
             l.id,
             t.full_name as tenant_full_name,
             l.end_date,
             (l.end_date - $2::date)::int as days_until
           from leases l
           join tenants t on t.id = l.tenant_id
           where l.organization_id = $1
             and l.status = 'active'
             and l.end_date is not null
             and l.end_date >= $2::date
             and l.end_date <= ($2::date + $3::int)
           order by l.end_date asc
           limit $4
         )
         select
           s.active_tenant_count,
           s.ending_soon_count,
           s.next_end_date,
           e.id,
           e.tenant_full_name,
           e.end_date,
           e.days_until
         from stats s
         left join ending e on true`,
        [organizationId, todayIsoDate, withinDays, limit]
      );

      const first = result.rows[0];
      const endingSoon = result.rows
        .filter((row) => row.id !== null && row.end_date !== null && row.tenant_full_name !== null)
        .map((row) => ({
          id: row.id as string,
          tenantFullName: row.tenant_full_name as string,
          endDate:
            row.end_date instanceof Date
              ? row.end_date.toISOString().slice(0, 10)
              : String(row.end_date).slice(0, 10),
          daysUntil: Number(row.days_until ?? 0)
        }));

      return {
        activeTenantCount: Number(first?.active_tenant_count ?? 0),
        endingSoonCount: Number(first?.ending_soon_count ?? 0),
        nextEndDate:
          first?.next_end_date == null
            ? null
            : first.next_end_date instanceof Date
              ? first.next_end_date.toISOString().slice(0, 10)
              : String(first.next_end_date).slice(0, 10),
        endingSoon
      };
    },

    async getCurrentLeaseByTenantAuthUserId(
      tenantAuthUserId: string,
      organizationId: string
    ): Promise<LeaseWithTenantView | null> {
      const result = await client.query<LeaseWithTenantRow>(
        `select
           l.id, l.organization_id, l.unit_id, l.tenant_id,
            l.start_date, l.end_date, l.monthly_rent_amount, l.currency_code,
            l.term_type, l.fixed_term_months, l.auto_renew_to_monthly,
            l.payment_frequency, l.payment_start_date, l.due_day_of_month, l.deposit_amount,
            l.move_in_mode, l.deposit_settled_externally, l.deposit_settled_note,
            l.status, l.signed_at, l.signing_method, l.activated_at, l.created_at,
           t.full_name  as tenant_full_name,
           t.email      as tenant_email
         from leases l
         join tenants t on t.id = l.tenant_id
         where t.auth_user_id = $1
           and l.organization_id = $2
           and l.status in ('active', 'pending')
         order by
           case when l.status = 'active' then 0 else 1 end,
           l.start_date desc
         limit 1`,
        [tenantAuthUserId, organizationId]
      );

      return result.rows[0] ? mapLeaseWithTenant(result.rows[0]) : null;
    },

    async listTenantsByOrganization(organizationId: string): Promise<Tenant[]> {
      const result = await client.query<TenantRow>(
        `select ${TENANT_COLUMNS}
         from tenants
         where organization_id = $1
         order by full_name asc
         limit 50`,
        [organizationId]
      );
      return result.rows.map(mapTenant);
    },

    async listTenantIdsWithCurrentLeases(organizationId: string): Promise<string[]> {
      const result = await client.query<{ tenant_id: string }>(
        `select distinct tenant_id
         from leases
         where organization_id = $1
           and status in ('active', 'pending')`,
        [organizationId]
      );
      return result.rows.map((row) => row.tenant_id);
    },

    async getTenantById(tenantId: string, organizationId: string): Promise<Tenant | null> {
      const result = await client.query<TenantRow>(
        `select ${TENANT_COLUMNS}
         from tenants
         where id = $1 and organization_id = $2`,
        [tenantId, organizationId]
      );
      return result.rows[0] ? mapTenant(result.rows[0]) : null;
    },

    async findTenantByNormalizedPhone(phoneNormalized: string): Promise<Tenant | null> {
      const result = await client.query<TenantRow>(
        `select ${TENANT_COLUMNS}
         from tenants
         where account_status <> 'deleted'
           and (
             phone_normalized = $1
             or regexp_replace(coalesce(whatsapp_number, ''), '\\D', '', 'g') = $1
             or regexp_replace(coalesce(phone, ''), '\\D', '', 'g') = $1
             or regexp_replace(coalesce(phone, ''), '\\D', '', 'g') = ('0' || substr($1, 4))
           )
         order by
           case when auth_user_id is not null then 0 else 1 end,
           created_at desc
         limit 1`,
        [phoneNormalized]
      );
      return result.rows[0] ? mapTenant(result.rows[0]) : null;
    },

    async findTenantByEmail(email: string): Promise<Tenant | null> {
      const normalizedEmail = email.trim().toLowerCase();
      if (!normalizedEmail) {
        return null;
      }

      const result = await client.query<TenantRow>(
        `select ${TENANT_COLUMNS}
         from tenants
         where account_status <> 'deleted'
           and lower(trim(coalesce(email, ''))) = $1
         order by
           case when auth_user_id is not null then 0 else 1 end,
           created_at desc
         limit 1`,
        [normalizedEmail]
      );
      return result.rows[0] ? mapTenant(result.rows[0]) : null;
    },

    async getLeaseById(leaseId: string, organizationId: string): Promise<LeaseWithTenantView | null> {
      const result = await client.query<LeaseWithTenantRow>(
        `select
           l.id, l.organization_id, l.unit_id, l.tenant_id,
           l.start_date, l.end_date, l.monthly_rent_amount, l.currency_code,
           l.term_type, l.fixed_term_months, l.auto_renew_to_monthly,
           l.payment_frequency, l.payment_start_date, l.due_day_of_month, l.deposit_amount,
           l.move_in_mode, l.deposit_settled_externally, l.deposit_settled_note,
           l.status, l.signed_at, l.signing_method, l.activated_at, l.created_at,
           t.full_name  as tenant_full_name,
           t.email      as tenant_email
         from leases l
         join tenants t on t.id = l.tenant_id
         where l.id = $1 and l.organization_id = $2`,
        [leaseId, organizationId]
      );
      return result.rows[0] ? mapLeaseWithTenant(result.rows[0]) : null;
    },

    async listLeaseChargeTemplates(
      leaseId: string,
      organizationId: string
    ): Promise<LeaseChargeTemplate[]> {
      const result = await client.query<LeaseChargeRow>(
        `select
           id, organization_id, lease_id, label, charge_type,
           amount, currency_code, frequency, start_date, end_date, created_at
         from lease_charge_templates
         where lease_id = $1 and organization_id = $2
         order by created_at asc, id asc`,
        [leaseId, organizationId]
      );
      return result.rows.map(mapLeaseChargeTemplate);
    },

    async listLeaseEconomicTerms(
      leaseId: string,
      organizationId: string
    ): Promise<LeaseEconomicTerm[]> {
      try {
        const result = await client.query<LeaseEconomicTermRow>(
          `select
             id, organization_id, lease_id, effective_date,
             monthly_rent_amount, currency_code, created_by_user_id, created_at, note
           from lease_economic_terms
           where lease_id = $1 and organization_id = $2
           order by effective_date desc, created_at desc`,
          [leaseId, organizationId]
        );
        return result.rows.map(mapLeaseEconomicTerm);
      } catch (error) {
        if (isLeaseEconomicTermsSchemaMissing(error)) {
          throw new Error("LEASE_ECONOMIC_TERMS_SCHEMA_NOT_READY");
        }
        throw error;
      }
    },

    async amendLeaseEconomics(
      input: AmendLeaseEconomicsRecordInput
    ): Promise<AmendLeaseEconomicsRecordOutput> {
      try {
        return await withTransaction(transactionCapableClient, async (queryable) => {
          const leaseResult = await queryable.query<LeaseRow>(
            `select
               id, organization_id, unit_id, tenant_id,
               start_date, end_date, monthly_rent_amount, currency_code,
               term_type, fixed_term_months, auto_renew_to_monthly,
               payment_frequency, payment_start_date, due_day_of_month, deposit_amount,
               move_in_mode, deposit_settled_externally, deposit_settled_note,
               status, signed_at, signing_method, activated_at, created_at
             from leases
             where id = $1 and organization_id = $2
             limit 1`,
            [input.leaseId, input.organizationId]
          );
          const leaseRow = leaseResult.rows[0];
          if (!leaseRow) {
            throw new Error("LEASE_NOT_FOUND");
          }

          const termInsert = await queryable.query<LeaseEconomicTermRow>(
            `insert into lease_economic_terms (
               id, organization_id, lease_id, effective_date,
               monthly_rent_amount, currency_code, created_by_user_id, note
             ) values ($1, $2, $3, $4, $5, $6, $7, $8)
             returning
               id, organization_id, lease_id, effective_date,
               monthly_rent_amount, currency_code, created_by_user_id, created_at, note`,
            [
              input.id,
              input.organizationId,
              input.leaseId,
              input.effectiveDate,
              input.monthlyRentAmount,
              leaseRow.currency_code,
              input.createdByUserId,
              input.note
            ]
          );
          const term = mapLeaseEconomicTerm(termInsert.rows[0]);

          // Policy: leases.monthly_rent_amount always mirrors latest term by effective_date.
          const latestResult = await queryable.query<{
            monthly_rent_amount: string | number;
          }>(
            `select monthly_rent_amount
             from lease_economic_terms
             where lease_id = $1 and organization_id = $2
             order by effective_date desc, created_at desc
             limit 1`,
            [input.leaseId, input.organizationId]
          );
          const latestRent = latestResult.rows[0]?.monthly_rent_amount;
          if (latestRent === undefined) {
            throw new Error("LEASE_ECONOMIC_TERM_MISSING");
          }

          const updatedLeaseResult = await queryable.query<LeaseRow>(
            `update leases
             set monthly_rent_amount = $1
             where id = $2 and organization_id = $3
             returning
               id, organization_id, unit_id, tenant_id,
               start_date, end_date, monthly_rent_amount, currency_code,
               term_type, fixed_term_months, auto_renew_to_monthly,
               payment_frequency, payment_start_date, due_day_of_month, deposit_amount,
               move_in_mode, deposit_settled_externally, deposit_settled_note,
               status, signed_at, signing_method, activated_at, created_at`,
            [latestRent, input.leaseId, input.organizationId]
          );
          const updatedLease = updatedLeaseResult.rows[0];
          if (!updatedLease) {
            throw new Error("LEASE_NOT_FOUND");
          }

          return {
            term,
            lease: mapLease(updatedLease)
          };
        });
      } catch (error) {
        if (error instanceof Error && error.message === "LEASE_NOT_FOUND") {
          throw error;
        }
        if (
          error instanceof Error
          && /unique|duplicate/i.test(error.message)
          && /lease_economic_terms|effective_date/i.test(error.message)
        ) {
          throw new Error("LEASE_ECONOMIC_TERM_EFFECTIVE_DATE_EXISTS");
        }
        if (isLeaseEconomicTermsSchemaMissing(error)) {
          throw new Error("LEASE_ECONOMIC_TERMS_SCHEMA_NOT_READY");
        }
        throw error;
      }
    },

    async getLatestLedgerEventId(organizationId: string): Promise<number | null> {
      const result = await client.query<{ max_id: number | null }>(
        `select max(ledger_event_id) as max_id
         from finance_ledger_entries
         where organization_id = $1`,
        [organizationId]
      );
      const value = result.rows[0]?.max_id;
      return value === null || value === undefined ? null : Number(value);
    },

    async listMoveOutsByOrganization(organizationId: string): Promise<MoveOutListItem[]> {
      const result = await client.query<MoveOutListRow>(
        `select
           mo.id          as move_out_id,
           mo.lease_id,
           mo.move_out_date,
           coalesce(mo.departure_effective_date, mo.move_out_date) as departure_effective_date,
           coalesce(mo.lease_end_date, mo.move_out_date) as lease_end_date,
           mo.reason,
           mo.status,
           mo.deposit_refund_amount,
           mo.currency_code,
           mo.updated_at,
           t.full_name    as tenant_full_name,
           p.name         as property_name,
           u.unit_number  as unit_label
         from move_outs mo
         join leases l on l.id = mo.lease_id
         join tenants t on t.id = l.tenant_id
         left join units u on u.id = l.unit_id
         left join properties p on p.id = u.property_id
         where mo.organization_id = $1
         order by mo.updated_at desc`,
        [organizationId]
      );

      return result.rows.map((row) => ({
        moveOutId: row.move_out_id,
        leaseId: row.lease_id,
        moveOutDate: toIsoDate(row.move_out_date),
        departureEffectiveDate: toIsoDate(row.departure_effective_date),
        leaseEndDate: toIsoDate(row.lease_end_date),
        reason: row.reason,
        status: row.status,
        depositRefundAmount: row.deposit_refund_amount === null || row.deposit_refund_amount === undefined
          ? null
          : toNumber(row.deposit_refund_amount),
        currencyCode: row.currency_code,
        tenantFullName: row.tenant_full_name,
        propertyName: row.property_name,
        unitLabel: row.unit_label,
        updatedAtIso: toIso(row.updated_at)
      }));
    },

    async getMoveOutByLeaseId(leaseId: string, organizationId: string): Promise<MoveOutAggregateRecord | null> {
      const moveOutResult = await client.query<MoveOutRow>(
        `select
           id, organization_id, lease_id, initiated_by_user_id, move_out_date,
           lease_end_date, departure_effective_date, ended_by, reason_code, reason_note, reason,
           status, deposit_held_amount, deposit_amount_overridden, deposit_disposition,
           deposit_retention_amount, deposit_retention_reason_code, deposit_retention_note,
           deposit_refund_amount, currency_code,
           closure_ledger_event_id, finalized_statement_snapshot, finalized_statement_hash,
           confirmed_at, closed_at, completed_at, cancelled_at, created_at, updated_at
         from move_outs
         where lease_id = $1 and organization_id = $2`,
        [leaseId, organizationId]
      );

      const moveOutRow = moveOutResult.rows[0];
      if (!moveOutRow) {
        return null;
      }

      const [chargeResult, inspectionResult] = await Promise.all([
        client.query<MoveOutChargeRow>(
          `select
             id, move_out_id, organization_id, charge_type, amount, currency_code,
             note, source_reference_type, source_reference_id, created_at
           from move_out_charges
           where move_out_id = $1 and organization_id = $2
           order by created_at asc`,
          [moveOutRow.id, organizationId]
        ),
        client.query<MoveOutInspectionRow>(
          `select
             id, move_out_id, organization_id, checklist_snapshot, notes,
             photo_document_ids, inspected_at, created_at, updated_at
           from move_out_inspections
           where move_out_id = $1 and organization_id = $2`,
          [moveOutRow.id, organizationId]
        )
      ]);

      return {
        moveOut: mapMoveOut(moveOutRow),
        charges: chargeResult.rows.map(mapMoveOutCharge),
        inspection: inspectionResult.rows[0] ? mapMoveOutInspection(inspectionResult.rows[0]) : null
      };
    },

    async upsertMoveOut(input: UpsertMoveOutRecordInput): Promise<MoveOut> {
      const result = await client.query<MoveOutRow>(
        `insert into move_outs (
           id, organization_id, lease_id, initiated_by_user_id, move_out_date,
           lease_end_date, departure_effective_date, reason, status, confirmed_at
         ) values (
           $1, $2, $3, $4, $5, $5, $5, $6, $7,
           case when $7 = 'confirmed' then now() else null end
         )
         on conflict (lease_id)
         do update set
           move_out_date = excluded.move_out_date,
           lease_end_date = excluded.lease_end_date,
           departure_effective_date = excluded.departure_effective_date,
           reason = excluded.reason,
           status = excluded.status,
           initiated_by_user_id = coalesce(move_outs.initiated_by_user_id, excluded.initiated_by_user_id),
           confirmed_at = case
             when excluded.status = 'confirmed' and move_outs.confirmed_at is null then now()
             else move_outs.confirmed_at
           end,
           updated_at = now()
         where move_outs.organization_id = excluded.organization_id
         returning
           id, organization_id, lease_id, initiated_by_user_id, move_out_date,
           lease_end_date, departure_effective_date, ended_by, reason_code, reason_note, reason,
           status, deposit_held_amount, deposit_amount_overridden, deposit_disposition,
           deposit_retention_amount, deposit_retention_reason_code, deposit_retention_note,
           deposit_refund_amount, currency_code,
           closure_ledger_event_id, finalized_statement_snapshot, finalized_statement_hash,
           confirmed_at, closed_at, completed_at, cancelled_at, created_at, updated_at`,
        [input.id, input.organizationId, input.leaseId, input.initiatedByUserId, input.moveOutDate, input.reason, input.status]
      );

      return mapMoveOut(result.rows[0]);
    },

    async createSimpleMoveOut(input: CreateSimpleMoveOutRecordInput): Promise<MoveOut> {
      return withTransaction(transactionCapableClient, async (queryable) => {
        const completedAt = input.status === "completed" ? new Date().toISOString() : null;
        const closureLedgerEventId =
          input.status === "completed" ? (input.closureLedgerEventId ?? null) : null;
        const finalizedStatementSnapshot =
          input.status === "completed" ? (input.finalizedStatementSnapshot ?? null) : null;
        const finalizedStatementHash =
          input.status === "completed" ? (input.finalizedStatementHash ?? null) : null;
        const result = await queryable.query<MoveOutRow>(
          `insert into move_outs (
             id, organization_id, lease_id, initiated_by_user_id,
             move_out_date, lease_end_date, departure_effective_date,
             ended_by, reason_code, reason_note, reason, status,
             deposit_held_amount, deposit_amount_overridden, deposit_disposition,
             deposit_retention_amount, deposit_retention_reason_code, deposit_retention_note,
             deposit_refund_amount, currency_code, completed_at,
             closure_ledger_event_id, finalized_statement_snapshot, finalized_statement_hash
           ) values (
             $1, $2, $3, $4,
             $5, $6, $5,
             $7, $8, $9, $9, $10,
             $11, $12, $13,
             $14, $15, $16,
             $17, $18, $19::timestamptz,
             $20, $21::jsonb, $22
           )
           on conflict (lease_id)
           do update set
             move_out_date = excluded.move_out_date,
             lease_end_date = excluded.lease_end_date,
             departure_effective_date = excluded.departure_effective_date,
             ended_by = excluded.ended_by,
             reason_code = excluded.reason_code,
             reason_note = excluded.reason_note,
             reason = excluded.reason,
             status = excluded.status,
             deposit_held_amount = excluded.deposit_held_amount,
             deposit_amount_overridden = excluded.deposit_amount_overridden,
             deposit_disposition = excluded.deposit_disposition,
             deposit_retention_amount = excluded.deposit_retention_amount,
             deposit_retention_reason_code = excluded.deposit_retention_reason_code,
             deposit_retention_note = excluded.deposit_retention_note,
             deposit_refund_amount = excluded.deposit_refund_amount,
             currency_code = excluded.currency_code,
             completed_at = excluded.completed_at,
             closure_ledger_event_id = excluded.closure_ledger_event_id,
             finalized_statement_snapshot = excluded.finalized_statement_snapshot,
             finalized_statement_hash = excluded.finalized_statement_hash,
             cancelled_at = null,
             initiated_by_user_id = coalesce(move_outs.initiated_by_user_id, excluded.initiated_by_user_id),
             updated_at = now()
           where move_outs.organization_id = excluded.organization_id
             and move_outs.status not in ('completed', 'closed')
           returning
             id, organization_id, lease_id, initiated_by_user_id, move_out_date,
             lease_end_date, departure_effective_date, ended_by, reason_code, reason_note, reason,
             status, deposit_held_amount, deposit_amount_overridden, deposit_disposition,
             deposit_retention_amount, deposit_retention_reason_code, deposit_retention_note,
             deposit_refund_amount, currency_code,
             closure_ledger_event_id, finalized_statement_snapshot, finalized_statement_hash,
             confirmed_at, closed_at, completed_at, cancelled_at, created_at, updated_at`,
          [
            input.id,
            input.organizationId,
            input.leaseId,
            input.initiatedByUserId,
            input.departureEffectiveDate,
            input.leaseEndDate,
            input.endedBy,
            input.reasonCode,
            input.reasonNote,
            input.status,
            input.depositHeldAmount,
            input.depositAmountOverridden,
            input.depositDisposition,
            input.depositRetentionAmount,
            input.depositRetentionReasonCode,
            input.depositRetentionNote,
            input.depositRefundAmount,
            input.currencyCode,
            completedAt,
            closureLedgerEventId,
            finalizedStatementSnapshot === null
              ? null
              : JSON.stringify(finalizedStatementSnapshot),
            finalizedStatementHash
          ]
        );

        if (!result.rows[0]) {
          throw new Error("MOVE_OUT_ALREADY_COMPLETED");
        }

        if (input.status === "completed") {
          await queryable.query(
            `with ended_lease as (
               update leases
               set status = 'ended',
                   end_date = $1
               where id = $2 and organization_id = $3
               returning unit_id
             )
             update units
             set status = 'vacant'
             where id in (select unit_id from ended_lease)`,
            [input.leaseEndDate, input.leaseId, input.organizationId]
          );
        }

        return mapMoveOut(result.rows[0]);
      });
    },

    async applyMoveOutDeparture(input: {
      moveOutId: string;
      organizationId: string;
      leaseId: string;
      closureLedgerEventId?: number | null;
      finalizedStatementSnapshot?: unknown | null;
      finalizedStatementHash?: string | null;
    }): Promise<MoveOut | null> {
      return withTransaction(transactionCapableClient, async (queryable) => {
        const moveOutResult = await queryable.query<MoveOutRow>(
          `update move_outs
           set status = 'completed',
               completed_at = coalesce(completed_at, now()),
               closure_ledger_event_id = coalesce($3, closure_ledger_event_id),
               finalized_statement_snapshot = coalesce($4::jsonb, finalized_statement_snapshot),
               finalized_statement_hash = coalesce($5, finalized_statement_hash),
               updated_at = now()
           where id = $1
             and organization_id = $2
             and status = 'planned'
           returning
             id, organization_id, lease_id, initiated_by_user_id, move_out_date,
             lease_end_date, departure_effective_date, ended_by, reason_code, reason_note, reason,
             status, deposit_held_amount, deposit_amount_overridden, deposit_disposition,
             deposit_retention_amount, deposit_retention_reason_code, deposit_retention_note,
             deposit_refund_amount, currency_code,
             closure_ledger_event_id, finalized_statement_snapshot, finalized_statement_hash,
             confirmed_at, closed_at, completed_at, cancelled_at, created_at, updated_at`,
          [
            input.moveOutId,
            input.organizationId,
            input.closureLedgerEventId ?? null,
            input.finalizedStatementSnapshot === undefined || input.finalizedStatementSnapshot === null
              ? null
              : JSON.stringify(input.finalizedStatementSnapshot),
            input.finalizedStatementHash ?? null
          ]
        );

        const moveOutRow = moveOutResult.rows[0];
        if (!moveOutRow) {
          const existing = await queryable.query<MoveOutRow>(
            `select
               id, organization_id, lease_id, initiated_by_user_id, move_out_date,
               lease_end_date, departure_effective_date, ended_by, reason_code, reason_note, reason,
               status, deposit_held_amount, deposit_amount_overridden, deposit_disposition,
               deposit_retention_amount, deposit_retention_reason_code, deposit_retention_note,
               deposit_refund_amount, currency_code,
               closure_ledger_event_id, finalized_statement_snapshot, finalized_statement_hash,
               confirmed_at, closed_at, completed_at, cancelled_at, created_at, updated_at
             from move_outs
             where id = $1 and organization_id = $2`,
            [input.moveOutId, input.organizationId]
          );
          const row = existing.rows[0];
          return row && row.status === "completed" ? mapMoveOut(row) : null;
        }

        const leaseEndDate = moveOutRow.lease_end_date
          ? toIsoDate(moveOutRow.lease_end_date)
          : toIsoDate(moveOutRow.departure_effective_date ?? moveOutRow.move_out_date);

        await queryable.query(
          `with ended_lease as (
             update leases
             set status = 'ended',
                 end_date = $1
             where id = $2 and organization_id = $3
             returning unit_id
           )
           update units
           set status = 'vacant'
           where id in (select unit_id from ended_lease)`,
          [leaseEndDate, input.leaseId, input.organizationId]
        );

        return mapMoveOut(moveOutRow);
      });
    },

    async cancelMoveOut(input: {
      moveOutId: string;
      organizationId: string;
    }): Promise<MoveOut | null> {
      const result = await client.query<MoveOutRow>(
        `update move_outs
         set status = 'cancelled',
             cancelled_at = now(),
             updated_at = now()
         where id = $1
           and organization_id = $2
           and status = 'planned'
         returning
           id, organization_id, lease_id, initiated_by_user_id, move_out_date,
           lease_end_date, departure_effective_date, ended_by, reason_code, reason_note, reason,
           status, deposit_held_amount, deposit_amount_overridden, deposit_disposition,
           deposit_retention_amount, deposit_retention_reason_code, deposit_retention_note,
           deposit_refund_amount, currency_code,
           closure_ledger_event_id, finalized_statement_snapshot, finalized_statement_hash,
           confirmed_at, closed_at, completed_at, cancelled_at, created_at, updated_at`,
        [input.moveOutId, input.organizationId]
      );

      return result.rows[0] ? mapMoveOut(result.rows[0]) : null;
    },

    async applyDueMoveOutsForOrganization(organizationId: string, todayIsoDate: string): Promise<number> {
      const due = await client.query<{ id: string; lease_id: string }>(
        `select id, lease_id
         from move_outs
         where organization_id = $1
           and status = 'planned'
           and departure_effective_date <= $2::date`,
        [organizationId, todayIsoDate]
      );

      let applied = 0;
      for (const row of due.rows) {
        const result = await repository.applyMoveOutDeparture({
          moveOutId: row.id,
          organizationId,
          leaseId: row.lease_id
        });
        if (result?.status === "completed") {
          applied += 1;
        }
      }
      return applied;
    },

    async replaceMoveOutCharges(input: ReplaceMoveOutChargeRecordInput): Promise<MoveOutCharge[]> {
      return withTransaction(transactionCapableClient, async (queryable) => {
        await queryable.query(
          `delete from move_out_charges where move_out_id = $1 and organization_id = $2`,
          [input.moveOutId, input.organizationId]
        );

        const charges: MoveOutCharge[] = [];
        for (const charge of input.charges) {
          const result = await queryable.query<MoveOutChargeRow>(
            `insert into move_out_charges (
               id, move_out_id, organization_id, charge_type, amount, currency_code,
               note, source_reference_type, source_reference_id
             ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             returning
               id, move_out_id, organization_id, charge_type, amount, currency_code,
               note, source_reference_type, source_reference_id, created_at`,
            [
              charge.id,
              input.moveOutId,
              input.organizationId,
              charge.chargeType,
              charge.amount,
              charge.currencyCode,
              charge.note,
              charge.sourceReferenceType,
              charge.sourceReferenceId
            ]
          );
          charges.push(mapMoveOutCharge(result.rows[0]));
        }

        return charges;
      });
    },

    async upsertMoveOutInspection(input: UpsertMoveOutInspectionRecordInput): Promise<MoveOutInspection> {
      const result = await client.query<MoveOutInspectionRow>(
        `insert into move_out_inspections (
           id, move_out_id, organization_id, checklist_snapshot, notes, photo_document_ids, inspected_at
         ) values ($1, $2, $3, $4::jsonb, $5, $6::jsonb, $7::timestamptz)
         on conflict (move_out_id)
         do update set
           checklist_snapshot = excluded.checklist_snapshot,
           notes = excluded.notes,
           photo_document_ids = excluded.photo_document_ids,
           inspected_at = excluded.inspected_at,
           updated_at = now()
         where move_out_inspections.organization_id = excluded.organization_id
         returning
           id, move_out_id, organization_id, checklist_snapshot, notes,
           photo_document_ids, inspected_at, created_at, updated_at`,
        [
          input.id,
          input.moveOutId,
          input.organizationId,
          JSON.stringify(input.checklistSnapshot),
          input.notes,
          JSON.stringify(input.photoDocumentIds),
          input.inspectedAtIso
        ]
      );

      return mapMoveOutInspection(result.rows[0]);
    },

    async closeMoveOut(input: CloseMoveOutRecordInput): Promise<MoveOut | null> {
      const result = await client.query<MoveOutRow>(
        `update move_outs
         set status = 'closed',
             closure_ledger_event_id = $3,
             finalized_statement_snapshot = $4::jsonb,
             finalized_statement_hash = $5,
             closed_at = now(),
             updated_at = now()
         where id = $1
           and organization_id = $2
           and status = 'confirmed'
         returning
           id, organization_id, lease_id, initiated_by_user_id, move_out_date,
           lease_end_date, departure_effective_date, ended_by, reason_code, reason_note, reason,
           status, deposit_held_amount, deposit_amount_overridden, deposit_disposition,
           deposit_retention_amount, deposit_retention_reason_code, deposit_retention_note,
           deposit_refund_amount, currency_code,
           closure_ledger_event_id, finalized_statement_snapshot, finalized_statement_hash,
           confirmed_at, closed_at, completed_at, cancelled_at, created_at, updated_at`,
        [
          input.moveOutId,
          input.organizationId,
          input.closureLedgerEventId,
          JSON.stringify(input.finalizedStatementSnapshot),
          input.finalizedStatementHash
        ]
      );

      return result.rows[0] ? mapMoveOut(result.rows[0]) : null;
    },

    async updateTenant(input: UpdateTenantRecordInput): Promise<Tenant | null> {
      const phoneNormalized = input.phone ? normalizeTenantPhoneNumber(input.phone) : null;
      const result = await client.query<TenantRow>(
        `update tenants
         set full_name = $1, email = $2, phone = $3, phone_normalized = $4, date_of_birth = $5, photo_url = $6, employment_status = $7, job_title = $8, monthly_income = $9, number_of_occupants = $10
         where id = $11 and organization_id = $12
         returning ${TENANT_COLUMNS}`,
        [input.fullName, input.email, input.phone, phoneNormalized, input.dateOfBirth, input.photoUrl, input.employmentStatus, input.jobTitle, input.monthlyIncome, input.numberOfOccupants, input.id, input.organizationId]
      );
      return result.rows[0] ? mapTenant(result.rows[0]) : null;
    },

    async updateTenantMobileProfile(input: UpdateTenantMobileProfileInput): Promise<Tenant | null> {
      const phoneNormalized = input.phone
        ? normalizeTenantPhoneNumber(input.phone)
        : input.whatsappNumber
          ? normalizeTenantPhoneNumber(input.whatsappNumber)
          : null;
      const result = await client.query<TenantRow>(
        `update tenants
         set full_name = $1,
             phone = $2,
             whatsapp_number = $3,
             whatsapp_opt_in = $4,
             phone_normalized = coalesce($5, phone_normalized)
         where id = $6 and organization_id = $7
         returning ${TENANT_COLUMNS}`,
        [input.fullName, input.phone, input.whatsappNumber, input.whatsappOptIn, phoneNormalized, input.id, input.organizationId]
      );
      return result.rows[0] ? mapTenant(result.rows[0]) : null;
    },

    async updateLease(input: UpdateLeaseRecordInput): Promise<Lease | null> {
      return withTransaction(transactionCapableClient, async (queryable) => {
        const result = await queryable.query<LeaseRow>(
          `with updated_lease as (
             update leases
             set end_date = $1,
                 status = $2,
                 signed_at = coalesce($5, signed_at),
                 signing_method = coalesce($6, signing_method),
                 activated_at = case
                   when $2 = 'active' and activated_at is null then now()
                   else activated_at
                 end
             where id = $3 and organization_id = $4
             returning
               id, organization_id, unit_id, tenant_id,
               start_date, end_date, monthly_rent_amount, currency_code,
               term_type, fixed_term_months, auto_renew_to_monthly,
               payment_frequency, payment_start_date, due_day_of_month, deposit_amount,
               move_in_mode, deposit_settled_externally, deposit_settled_note,
               status, signed_at, signing_method, activated_at, created_at
           ), updated_unit as (
             update units
             set status = 'occupied'
             where id in (select unit_id from updated_lease where status = 'active')
             returning id
           ), updated_listing as (
             update listings
             set status = 'draft',
                 published_at = null
             where unit_id in (select unit_id from updated_lease where status = 'active')
               and organization_id = $4
             returning id
           )
           select
             id, organization_id, unit_id, tenant_id,
             start_date, end_date, monthly_rent_amount, currency_code,
             term_type, fixed_term_months, auto_renew_to_monthly,
             payment_frequency, payment_start_date, due_day_of_month, deposit_amount,
             move_in_mode, deposit_settled_externally, deposit_settled_note,
             status, signed_at, signing_method, activated_at, created_at
           from updated_lease`,
          [input.endDate, input.status, input.id, input.organizationId, input.signedAt ?? null, input.signingMethod ?? null]
        );
        return result.rows[0] ? mapLease(result.rows[0]) : null;
      });
    },

    async deleteTenant(tenantId: string, organizationId: string): Promise<boolean> {
      const result = await client.query(
        `delete from tenants where id = $1 and organization_id = $2`,
        [tenantId, organizationId]
      );
      return (result.rowCount ?? 0) > 0;
    },

    async getTenantByAuthUserId(authUserId: string): Promise<Tenant | null> {
      const result = await client.query<TenantRow>(
        `select ${TENANT_COLUMNS}
         from tenants
         where auth_user_id = $1
         order by created_at desc
         limit 1`,
        [authUserId]
      );
      return result.rows[0] ? mapTenant(result.rows[0]) : null;
    },

    async getTenantByAuthUserIdAndOrganization(
      authUserId: string,
      organizationId: string
    ): Promise<Tenant | null> {
      const result = await client.query<TenantRow>(
        `select ${TENANT_COLUMNS}
         from tenants
         where auth_user_id = $1
           and organization_id = $2
         limit 1`,
        [authUserId, organizationId]
      );
      return result.rows[0] ? mapTenant(result.rows[0]) : null;
    },

    async requestTenantAccountDeletion(
      tenantId: string,
      organizationId: string
    ): Promise<Tenant | null> {
      const result = await client.query<TenantRow>(
        `update tenants
         set account_status = 'pending_deletion',
             deletion_requested_at = now(),
             deletion_reminder_sent_at = null
         where id = $1
           and organization_id = $2
           and account_status = 'active'
           and auth_user_id is not null
         returning ${TENANT_COLUMNS}`,
        [tenantId, organizationId]
      );
      return result.rows[0] ? mapTenant(result.rows[0]) : null;
    },

    async cancelTenantAccountDeletion(
      tenantId: string,
      organizationId: string
    ): Promise<Tenant | null> {
      const result = await client.query<TenantRow>(
        `update tenants
         set account_status = 'active',
             deletion_requested_at = null,
             deletion_reminder_sent_at = null
         where id = $1
           and organization_id = $2
           and account_status = 'pending_deletion'
         returning ${TENANT_COLUMNS}`,
        [tenantId, organizationId]
      );
      return result.rows[0] ? mapTenant(result.rows[0]) : null;
    },

    async listTenantsPendingFinalization(cutoffIso: string): Promise<Tenant[]> {
      const result = await client.query<TenantRow>(
        `select ${TENANT_COLUMNS}
         from tenants
         where account_status = 'pending_deletion'
           and deletion_requested_at is not null
           and deletion_requested_at <= $1::timestamptz
         order by deletion_requested_at asc`,
        [cutoffIso]
      );
      return result.rows.map(mapTenant);
    },

    async listTenantsNeedingDeletionReminder(
      reminderBeforeIso: string,
      finalizeBeforeIso: string
    ): Promise<Tenant[]> {
      const result = await client.query<TenantRow>(
        `select ${TENANT_COLUMNS}
         from tenants
         where account_status = 'pending_deletion'
           and deletion_requested_at is not null
           and deletion_reminder_sent_at is null
           and deletion_requested_at <= $1::timestamptz
           and deletion_requested_at > $2::timestamptz
         order by deletion_requested_at asc`,
        [reminderBeforeIso, finalizeBeforeIso]
      );
      return result.rows.map(mapTenant);
    },

    async markTenantDeletionReminderSent(
      tenantId: string,
      organizationId: string
    ): Promise<void> {
      await client.query(
        `update tenants
         set deletion_reminder_sent_at = now()
         where id = $1
           and organization_id = $2
           and account_status = 'pending_deletion'`,
        [tenantId, organizationId]
      );
    },

    async finalizeTenantAccountDeletion(input: {
      tenantId: string;
      organizationId: string;
      emailHash: string | null;
      phoneHash: string | null;
      anonymizedFullName: string;
    }): Promise<{ authUserId: string | null; phoneNormalized: string | null } | null> {
      return withTransaction(transactionCapableClient, async (queryable) => {
        const existing = await queryable.query<{
          auth_user_id: string | null;
          phone_normalized: string | null;
        }>(
          `select auth_user_id, phone_normalized
           from tenants
           where id = $1
             and organization_id = $2
             and account_status = 'pending_deletion'
           for update`,
          [input.tenantId, input.organizationId]
        );

        const row = existing.rows[0];
        if (!row) {
          return null;
        }

        const authUserId = row.auth_user_id;
        const phoneNormalized = row.phone_normalized;

        await queryable.query(
          `update tenants
           set account_status = 'deleted',
               deleted_at = now(),
               auth_user_id = null,
               full_name = $3,
               email = null,
               phone = null,
               phone_normalized = null,
               whatsapp_number = null,
               whatsapp_opt_in = false,
               date_of_birth = null,
               photo_url = null,
               employment_status = null,
               job_title = null,
               monthly_income = null,
               number_of_occupants = null,
               email_hash = $4,
               phone_hash = $5
           where id = $1
             and organization_id = $2
             and account_status = 'pending_deletion'`,
          [
            input.tenantId,
            input.organizationId,
            input.anonymizedFullName,
            input.emailHash,
            input.phoneHash
          ]
        );

        if (phoneNormalized) {
          await queryable.query(
            `delete from tenant_login_otps where phone_normalized = $1`,
            [phoneNormalized]
          );
        }

        await queryable.query(
          `update tenant_invitations
           set revoked_at = coalesce(revoked_at, now())
           where tenant_id = $1
             and organization_id = $2
             and used_at is null
             and revoked_at is null`,
          [input.tenantId, input.organizationId]
        );

        if (authUserId) {
          await queryable.query(
            `update messages
             set sender_user_id = null
             where sender_user_id = $1
               and organization_id = $2`,
            [authUserId, input.organizationId]
          );
        }

        return { authUserId, phoneNormalized };
      });
    }
  };
  return repository;
}

export function createTenantLeaseRepositoryFromEnv(env: DatabaseEnvSource): TenantLeaseRepository {
  const envResult = readDatabaseEnv(env);
  if (!envResult.success) {
    throw new Error(envResult.error);
  }
  const pool = getSharedPool(envResult.data.connectionString);
  return createPostgresTenantLeaseRepository(pool);
}
