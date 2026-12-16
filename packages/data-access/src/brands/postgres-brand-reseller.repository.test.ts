/**
 * Brand/reseller repository unit tests — mock query client only; no DB.
 */

import { describe, expect, it, vi } from "vitest";
import { canTransitionSubscriptionStatus } from "@hhousing/domain";
import {
  createPostgresBrandResellerRepository,
  type BrandResellerTransactionClient
} from "./postgres-brand-reseller.repository";

const SYNTHETIC_RESELLER_ID = "reseller_nhood_synthetic";
const SYNTHETIC_PACKAGE_ID = "pkg_nhood_core_pilot";
const SYNTHETIC_BRAND_ID = "brand_orbit_synthetic";

function makePackageRow(overrides: Record<string, unknown> = {}) {
  return {
    id: SYNTHETIC_PACKAGE_ID,
    reseller_id: SYNTHETIC_RESELLER_ID,
    code: "core_pilot",
    name: "Core Pilot",
    description: null,
    status: "active",
    is_default: false,
    created_at: "2026-12-14T00:00:00.000Z",
    updated_at: "2026-12-14T00:00:00.000Z",
    ...overrides
  };
}

function makeSubscriptionRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "sub_1",
    organization_id: "org_1",
    package_id: SYNTHETIC_PACKAGE_ID,
    status: "active",
    starts_at: "2026-12-14T00:00:00.000Z",
    ends_at: null,
    updated_at: "2026-12-14T00:00:00.000Z",
    updated_by_user_id: null,
    created_at: "2026-12-14T00:00:00.000Z",
    ...overrides
  };
}

function makeProvisioningRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "prov_1",
    reseller_id: SYNTHETIC_RESELLER_ID,
    requested_by_user_id: "11111111-1111-1111-1111-111111111111",
    organization_name: "Demo Org",
    package_id: SYNTHETIC_PACKAGE_ID,
    contact_email: "admin@example.invalid",
    contact_name: null,
    admin_role: "property_manager",
    notes: null,
    status: "requested",
    organization_id: null,
    idempotency_key: "idem-1",
    created_at: "2026-12-14T00:00:00.000Z",
    updated_at: "2026-12-14T00:00:00.000Z",
    activated_at: null,
    activated_by_user_id: null,
    ...overrides
  };
}

function makeOrgRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "org_1",
    name: "Demo Org",
    logo_url: null,
    contact_email: "admin@example.invalid",
    contact_phone: null,
    contact_whatsapp: null,
    website_url: null,
    address: null,
    email_signature: null,
    status: "active",
    created_at: "2026-12-14T00:00:00.000Z",
    registration_number: null,
    vat_number: null,
    capital: null,
    country: null,
    city: null,
    state: null,
    zip_code: null,
    platform_experience: "entreprise",
    brand_id: SYNTHETIC_BRAND_ID,
    reseller_id: SYNTHETIC_RESELLER_ID,
    org_kind: "customer",
    ...overrides
  };
}

describe("getBrandHostByHostname", () => {
  it("returns mapped host for normalized hostname", async () => {
    const client: BrandResellerTransactionClient = {
      query: vi.fn(async () => ({
        rows: [
          {
            id: "bh_1",
            brand_id: SYNTHETIC_BRAND_ID,
            hostname: "orbit.localhost",
            environment: "development",
            is_primary: true,
            reseller_id: SYNTHETIC_RESELLER_ID,
            created_at: "2026-12-14T00:00:00.000Z"
          }
        ],
        rowCount: 1
      })),
      connect: vi.fn()
    };

    const repo = createPostgresBrandResellerRepository(client);
    const host = await repo.getBrandHostByHostname("Orbit.Localhost");
    expect(host).toEqual({
      id: "bh_1",
      brandId: SYNTHETIC_BRAND_ID,
      hostname: "orbit.localhost",
      environment: "development",
      isPrimary: true,
      resellerId: SYNTHETIC_RESELLER_ID,
      createdAtIso: "2026-12-14T00:00:00.000Z"
    });
  });
});

describe("getPackageWithEntitlements — package reseller mismatch", () => {
  it("rejects when expectedResellerId does not match package.reseller_id", async () => {
    const client: BrandResellerTransactionClient = {
      query: vi.fn(async () => ({
        rows: [makePackageRow({ reseller_id: "reseller_other" })],
        rowCount: 1
      })),
      connect: vi.fn()
    };
    const repo = createPostgresBrandResellerRepository(client);

    await expect(
      repo.getPackageWithEntitlements(SYNTHETIC_PACKAGE_ID, SYNTHETIC_RESELLER_ID)
    ).rejects.toThrow("PACKAGE_RESELLER_MISMATCH");
  });

  it("returns package + entitlements when reseller matches", async () => {
    const query = vi.fn(async (sql: string) => {
      if (/from commercial_packages/i.test(sql)) {
        return { rows: [makePackageRow()], rowCount: 1 };
      }
      if (/from package_entitlements/i.test(sql)) {
        return {
          rows: [
            {
              package_id: SYNTHETIC_PACKAGE_ID,
              module_key: "portfolio",
              enabled: true
            }
          ],
          rowCount: 1
        };
      }
      return { rows: [], rowCount: 0 };
    });
    const client: BrandResellerTransactionClient = {
      query,
      connect: vi.fn()
    };
    const repo = createPostgresBrandResellerRepository(client);
    const result = await repo.getPackageWithEntitlements(
      SYNTHETIC_PACKAGE_ID,
      SYNTHETIC_RESELLER_ID
    );

    expect(result?.package.id).toBe(SYNTHETIC_PACKAGE_ID);
    expect(result?.entitlements).toHaveLength(1);
    expect(result?.entitlements[0]?.moduleKey).toBe("portfolio");
  });
});

describe("updateSubscriptionStatus — domain transition helper", () => {
  it("denies reseller_admin activating from pending_activation", async () => {
    const client: BrandResellerTransactionClient = {
      query: vi.fn(async () => ({
        rows: [makeSubscriptionRow({ status: "pending_activation" })],
        rowCount: 1
      })),
      connect: vi.fn()
    };
    const repo = createPostgresBrandResellerRepository(client);

    expect(
      canTransitionSubscriptionStatus({
        from: "pending_activation",
        to: "active",
        actor: "reseller_admin"
      })
    ).toBe(false);

    await expect(
      repo.updateSubscriptionStatus({
        organizationId: "org_1",
        toStatus: "active",
        actor: "reseller_admin",
        updatedByUserId: "11111111-1111-1111-1111-111111111111"
      })
    ).rejects.toThrow("SUBSCRIPTION_STATUS_TRANSITION_DENIED");
  });

  it("allows platform_admin active ← pending_activation", async () => {
    const query = vi.fn(async (sql: string) => {
      if (/select[\s\S]*from organization_subscriptions/i.test(sql)) {
        return {
          rows: [makeSubscriptionRow({ status: "pending_activation" })],
          rowCount: 1
        };
      }
      if (/update organization_subscriptions/i.test(sql)) {
        return {
          rows: [makeSubscriptionRow({ status: "active" })],
          rowCount: 1
        };
      }
      return { rows: [], rowCount: 0 };
    });
    const client: BrandResellerTransactionClient = {
      query,
      connect: vi.fn()
    };
    const repo = createPostgresBrandResellerRepository(client);

    const updated = await repo.updateSubscriptionStatus({
      organizationId: "org_1",
      toStatus: "active",
      actor: "platform_admin",
      updatedByUserId: "11111111-1111-1111-1111-111111111111"
    });

    expect(updated.status).toBe("active");
  });
});

describe("fulfillProvisioningRequest — idempotency", () => {
  it("returns existing org when request already activated", async () => {
    const txQuery = vi.fn(async (sql: string) => {
      if (/^\s*begin/i.test(sql) || /^\s*commit/i.test(sql) || /^\s*rollback/i.test(sql)) {
        return { rows: [], rowCount: 0 };
      }
      if (/from provisioning_requests/i.test(sql)) {
        return {
          rows: [
            makeProvisioningRow({
              status: "activated",
              organization_id: "org_1",
              activated_at: "2026-12-14T01:00:00.000Z"
            })
          ],
          rowCount: 1
        };
      }
      if (/from organizations/i.test(sql)) {
        return { rows: [makeOrgRow()], rowCount: 1 };
      }
      if (/from organization_subscriptions/i.test(sql)) {
        return { rows: [makeSubscriptionRow()], rowCount: 1 };
      }
      if (/from organization_memberships/i.test(sql)) {
        return { rows: [{ id: "mem_existing" }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });

    const poolClient = {
      query: txQuery,
      release: vi.fn()
    };

    const client: BrandResellerTransactionClient = {
      query: vi.fn(),
      connect: vi.fn(async () => poolClient as never)
    };

    const repo = createPostgresBrandResellerRepository(client);
    const result = await repo.fulfillProvisioningRequest({
      requestId: "prov_1",
      activatedByUserId: "22222222-2222-2222-2222-222222222222",
      adminUserId: "11111111-1111-1111-1111-111111111111",
      organizationId: "org_new_should_not_be_used",
      membershipId: "mem_new",
      subscriptionId: "sub_new"
    });

    expect(result.alreadyActivated).toBe(true);
    expect(result.organization.id).toBe("org_1");
    expect(result.organization.brandId).toBe(SYNTHETIC_BRAND_ID);
    expect(result.organization.resellerId).toBe(SYNTHETIC_RESELLER_ID);
    expect(result.membershipId).toBe("mem_existing");
    expect(txQuery.mock.calls.some((c) => /insert into organizations/i.test(String(c[0])))).toBe(
      false
    );
  });
});
