import type { Tenant } from "@hhousing/domain";
import { getSharedPoolFromEnv } from "@hhousing/data-access";
import {
  emptyTenantMobileNotices,
  invitationAuditNotices,
  leaseActivationNotice,
  mergeTenantMobileNotices,
  resolveTenantInviteEligibility,
  type TenantMobileAccess,
  type TenantMobileAccountStatus,
  type TenantMobileAuditEvent
} from "./tenant-mobile-access";

type InvitationRow = {
  id: string;
  created_at: string | Date;
  expires_at: string | Date;
  used_at: string | Date | null;
  revoked_at: string | Date | null;
};

type AuditRow = {
  entity_id: string | null;
  metadata: unknown;
  created_at: string | Date;
};

function toIso(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toTime(value: string | Date): number {
  const time = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isNaN(time) ? 0 : time;
}

function accountStatus(tenant: Tenant, invitation: InvitationRow | null): TenantMobileAccountStatus {
  if (tenant.authUserId) {
    return "activated";
  }
  if (!invitation) {
    return "none";
  }
  if (!invitation.used_at && !invitation.revoked_at && toTime(invitation.expires_at) > Date.now()) {
    return "pending";
  }
  return invitation.used_at ? "activated" : "expired";
}

export async function loadTenantMobileAccess(
  organizationId: string,
  tenant: Tenant,
  leases: Array<{ id: string; status: string }>
): Promise<TenantMobileAccess> {
  const hasActiveLease = leases.some((lease) => lease.status === "active");
  const eligibility = resolveTenantInviteEligibility(tenant, hasActiveLease);
  const empty: TenantMobileAccess = {
    accountStatus: tenant.authUserId ? "activated" : "none",
    invitationId: null,
    invitedAtIso: null,
    expiresAtIso: null,
    hasActiveLease,
    ...eligibility,
    notices: emptyTenantMobileNotices()
  };

  try {
    const pool = getSharedPoolFromEnv(process.env);
    const invitationResult = await pool.query<InvitationRow>(
      `select id, created_at, expires_at, used_at, revoked_at
         from tenant_invitations
        where organization_id = $1 and tenant_id = $2
        order by created_at desc
        limit 1`,
      [organizationId, tenant.id]
    );
    const invitation = invitationResult.rows[0] ?? null;
    const events: TenantMobileAuditEvent[] = [];

    if (invitation) {
      const invitationAudits = await pool.query<AuditRow>(
        `select entity_id, metadata, created_at
           from audit_logs
          where organization_id = $1
            and entity_type = 'tenant_invitation'
            and entity_id = $2
          order by created_at asc`,
        [organizationId, invitation.id]
      );
      for (const row of invitationAudits.rows) {
        const notices = invitationAuditNotices(row.metadata);
        if (notices.length) {
          events.push({ recordedAtIso: toIso(row.created_at), notices });
        }
      }
    }

    const tenantAudits = await pool.query<AuditRow>(
      `select entity_id, metadata, created_at
         from audit_logs
        where organization_id = $1
          and entity_type = 'tenant'
          and entity_id = $2
          and action_key in ('operations.tenant_invitation.resent', 'operations.tenant_invitation.unsent', 'operations.tenant_invitation.sent')
        order by created_at asc`,
      [organizationId, tenant.id]
    );
    for (const row of tenantAudits.rows) {
      const notices = invitationAuditNotices(row.metadata);
      if (notices.length) {
        events.push({ recordedAtIso: toIso(row.created_at), notices });
      }
    }

    const leaseIds = leases.map((lease) => lease.id);
    if (leaseIds.length) {
      const leaseAudits = await pool.query<AuditRow>(
        `select entity_id, metadata, created_at
           from audit_logs
          where organization_id = $1
            and entity_type = 'lease'
            and entity_id = any($2::text[])
            and action_key = 'operations.lease.communication_result'
          order by created_at asc`,
        [organizationId, leaseIds]
      );
      for (const row of leaseAudits.rows) {
        if (!row.entity_id) {
          continue;
        }
        const notice = leaseActivationNotice(row.metadata, row.entity_id);
        if (notice) {
          events.push({ recordedAtIso: toIso(row.created_at), notices: [notice] });
        }
      }
    }

    return {
      accountStatus: accountStatus(tenant, invitation),
      invitationId: invitation?.id ?? null,
      invitedAtIso: invitation ? toIso(invitation.created_at) : null,
      expiresAtIso: invitation ? toIso(invitation.expires_at) : null,
      hasActiveLease,
      ...eligibility,
      notices: mergeTenantMobileNotices(events)
    };
  } catch {
    return empty;
  }
}
