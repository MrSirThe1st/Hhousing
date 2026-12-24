import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Tenant } from "@hhousing/domain";
import {
  invitationAuditNotices,
  leaseActivationNotice,
  mergeTenantMobileNotices,
  resolveTenantInviteEligibility
} from "./tenant-mobile-access";
import { loadTenantMobileAccess } from "./tenant-mobile-access-load";

const poolQuery = vi.hoisted(() => vi.fn());

vi.mock("@hhousing/data-access", () => ({
  getSharedPoolFromEnv: () => ({ query: poolQuery })
}));

const tenant: Tenant = {
  id: "tenant-1",
  organizationId: "org-1",
  authUserId: null,
  fullName: "Jane Tenant",
  email: null,
  phone: "+243812345678",
  whatsappNumber: null,
  whatsappOptIn: true,
  dateOfBirth: null,
  photoUrl: null,
  employmentStatus: null,
  jobTitle: null,
  monthlyIncome: null,
  numberOfOccupants: null,
  accountStatus: "active",
  deletionRequestedAtIso: null,
  deletedAtIso: null,
  createdAtIso: "2026-01-01T00:00:00.000Z"
};

describe("tenant mobile access", () => {
  beforeEach(() => {
    poolQuery.mockReset();
    vi.stubEnv("NOTIFICATION_DEFAULT_CHANNELS", "email,whatsapp");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("allows phone-only tenants when WhatsApp is configured", () => {
    expect(resolveTenantInviteEligibility(tenant, true, ["email", "whatsapp"]).canInvite).toBe(true);
  });

  it("allows email-only tenants when email is configured", () => {
    expect(resolveTenantInviteEligibility({
      ...tenant,
      email: "tenant@example.com",
      phone: null,
      whatsappOptIn: false
    }, true, ["email"]).canInvite).toBe(true);
  });

  it("rejects invitation when the only available contact has no enabled channel", () => {
    expect(resolveTenantInviteEligibility(tenant, true, ["email"]).canInvite).toBe(false);
    expect(resolveTenantInviteEligibility({ ...tenant, authUserId: "user-1" }, true, ["whatsapp"]).canInvite).toBe(false);
    expect(resolveTenantInviteEligibility(tenant, false, ["whatsapp"]).canInvite).toBe(false);
  });

  it("keeps a successful channel when a later retry updates only the failed channel", () => {
    const notices = mergeTenantMobileNotices([
      {
        recordedAtIso: "2026-12-20T10:00:00.000Z",
        notices: [
          { channel: "email", status: "failed", attempt: "11111111-1111-4111-8111-111111111111", origin: "invitation" },
          { channel: "whatsapp", status: "sent", origin: "invitation" }
        ]
      },
      {
        recordedAtIso: "2026-12-20T11:00:00.000Z",
        notices: [
          { channel: "email", status: "sent", origin: "invitation" }
        ]
      }
    ]);

    expect(notices).toEqual([
      { channel: "email", status: "sent", origin: "invitation" },
      { channel: "whatsapp", status: "sent", origin: "invitation" }
    ]);
  });

  it("loads lease-activation invitation history for the tenant organization", async () => {
    poolQuery.mockImplementation(async (sql: string, params: unknown[]) => {
      expect(params[0]).toBe("org-1");
      if (sql.includes("from tenant_invitations")) {
        return {
          rows: [{
            id: "tin-lease",
            created_at: "2026-12-18T08:00:00.000Z",
            expires_at: "2099-12-25T08:00:00.000Z",
            used_at: null,
            revoked_at: null
          }]
        };
      }
      if (sql.includes("entity_type = 'tenant_invitation'")) {
        return { rows: [] };
      }
      if (sql.includes("entity_type = 'tenant'")) {
        return { rows: [] };
      }
      return {
        rows: [
          {
            entity_id: "lease-1",
            created_at: "2026-12-18T08:01:00.000Z",
            metadata: { channel: "email", status: "sent" }
          },
          {
            entity_id: "lease-1",
            created_at: "2026-12-18T08:01:00.000Z",
            metadata: {
              channel: "whatsapp",
              status: "failed",
              attempt: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
            }
          }
        ]
      };
    });

    const access = await loadTenantMobileAccess("org-1", tenant, [{ id: "lease-1", status: "active" }]);

    expect(access.accountStatus).toBe("pending");
    expect(access.invitationId).toBe("tin-lease");
    expect(access.invitedAtIso).toBe("2026-12-18T08:00:00.000Z");
    expect(access.canInvite).toBe(true);
    expect(access.notices).toEqual([
      { channel: "email", status: "sent", origin: "lease", leaseId: "lease-1" },
      {
        channel: "whatsapp",
        status: "failed",
        attempt: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        origin: "lease",
        leaseId: "lease-1"
      }
    ]);
    expect(invitationAuditNotices({ notifications: [{ channel: "email", status: "sent" }] })).toEqual([
      { channel: "email", status: "sent", origin: "invitation" }
    ]);
    expect(leaseActivationNotice({ channel: "email", status: "sent", documentId: "doc-1" }, "lease-1")).toBeNull();
  });
});
