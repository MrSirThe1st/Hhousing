import { randomUUID } from "crypto";
import { z } from "zod";
import type {
  ApiResult,
  AuthSession,
  ResellerAdminAuthSession
} from "@hhousing/api-contracts";
import type {
  BrandResellerRepository,
  CommercialPackageWithEntitlements,
  ResellerCommercialUsageAggregate
} from "@hhousing/data-access";
import {
  CORE_MODULE_KEYS,
  type CommercialPackage,
  type CoreModuleKey,
  type OrganizationSubscription,
  type OrganizationSubscriptionStatus,
  type ProvisioningAdminRole,
  type ProvisioningRequest
} from "@hhousing/domain";
import type { ResellerAdminPermission } from "@hhousing/domain";
import { requireAnyResellerPermission, requireResellerPermission } from "./reseller-access";

export interface ResellerHandlerDeps {
  brandResellerRepository: BrandResellerRepository;
  createId?: () => string;
  /** Optional request brand for host/session match (spoofing defense). */
  requestBrandId?: string | null;
  /** Platform audit sink (provision/package/entitlement/subscription). */
  createPlatformAuditLog?: (input: {
    id: string;
    actorUserId: string;
    actionKey: string;
    entityType: string;
    entityId: string | null;
    metadata: Record<string, unknown>;
  }) => Promise<unknown>;
}

type HandlerResult<T> = { status: number; body: ApiResult<T> };

function createIdDefault(): string {
  return randomUUID();
}

async function asResellerPermission(
  session: AuthSession | null,
  deps: ResellerHandlerDeps,
  permission?: ResellerAdminPermission
): Promise<
  | { ok: true; session: ResellerAdminAuthSession }
  | { ok: false; result: HandlerResult<never> }
> {
  const access = await requireResellerPermission(session, deps, permission);
  if (!access.ok) {
    return { ok: false, result: access.result };
  }
  return { ok: true, session: access.data.session };
}

async function writeAudit(
  deps: ResellerHandlerDeps,
  input: {
    actorUserId: string;
    actionKey: string;
    entityType: string;
    entityId: string | null;
    metadata?: Record<string, unknown>;
  }
): Promise<void> {
  if (!deps.createPlatformAuditLog) {
    return;
  }
  try {
    await deps.createPlatformAuditLog({
      id: randomUUID(),
      actorUserId: input.actorUserId,
      actionKey: input.actionKey,
      entityType: input.entityType,
      entityId: input.entityId,
      metadata: input.metadata ?? {}
    });
  } catch {
    // Audit must not block commercial ops; platform_audit_logs may be unavailable in tests.
  }
}

const coreModuleKeySchema = z.enum(
  CORE_MODULE_KEYS as unknown as [CoreModuleKey, ...CoreModuleKey[]]
);

const createPackageSchema = z.object({
  code: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).nullable().optional(),
  listPriceAmount: z.number().min(0).nullable().optional(),
  listPriceCurrency: z.enum(["USD", "CDF"]).optional(),
  billingPeriod: z.enum(["monthly", "yearly"]).optional(),
  entitlements: z
    .array(
      z.object({
        moduleKey: coreModuleKeySchema,
        enabled: z.boolean()
      })
    )
    .optional()
});

const updateEntitlementsSchema = z.object({
  entitlements: z
    .array(
      z.object({
        moduleKey: coreModuleKeySchema,
        enabled: z.boolean()
      })
    )
    .min(1)
});

const createProvisioningSchema = z.object({
  organizationName: z.string().trim().min(1).max(200),
  packageId: z.string().trim().min(1),
  contactEmail: z.string().trim().email().max(320),
  contactName: z.string().trim().max(200).nullable().optional(),
  adminRole: z.enum(["operator"]).default("operator"),
  notes: z.string().trim().max(2000).nullable().optional(),
  idempotencyKey: z.string().trim().min(1).max(200).nullable().optional()
});

const subscriptionStatusSchema = z.enum([
  "pending_activation",
  "active",
  "past_due",
  "suspended",
  "cancelled"
]);

const patchSubscriptionSchema = z.object({
  status: subscriptionStatusSchema
});

export async function getResellerMe(
  session: AuthSession | null,
  deps: ResellerHandlerDeps
): Promise<
  HandlerResult<{
    userId: string;
    resellerId: string;
    brandId: string;
    role: "reseller_admin";
  }>
> {
  const access = await asResellerPermission(session, deps);
  if (!access.ok) {
    return access.result;
  }
  const data = access.session;
  return {
    status: 200,
    body: {
      success: true,
      data: {
        userId: data.userId,
        resellerId: data.resellerId,
        brandId: data.brandId,
        role: "reseller_admin"
      }
    }
  };
}

export async function listResellerCustomers(
  session: AuthSession | null,
  deps: ResellerHandlerDeps
): Promise<HandlerResult<ResellerCommercialUsageAggregate>> {
  const access = await asResellerPermission(session, deps, "commercial");
  if (!access.ok) {
    return access.result;
  }

  const usage = await deps.brandResellerRepository.listResellerCommercialUsage(
    access.session.resellerId
  );
  return { status: 200, body: { success: true, data: usage } };
}

export async function listResellerPackages(
  session: AuthSession | null,
  deps: ResellerHandlerDeps
): Promise<HandlerResult<CommercialPackage[]>> {
  const access = await requireAnyResellerPermission(session, deps, [
    "commercial",
    "packages",
    "customers"
  ]);
  if (!access.ok) {
    return access.result;
  }

  const packages = await deps.brandResellerRepository.listPackagesForReseller(
    access.data.session.resellerId
  );
  return { status: 200, body: { success: true, data: packages } };
}

export async function createResellerPackage(
  session: AuthSession | null,
  body: unknown,
  deps: ResellerHandlerDeps
): Promise<HandlerResult<CommercialPackageWithEntitlements>> {
  const access = await asResellerPermission(session, deps, "packages");
  if (!access.ok) {
    return access.result;
  }

  const parsed = createPackageSchema.safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        success: false,
        code: "VALIDATION_ERROR",
        error: parsed.error.issues[0]?.message ?? "Invalid package payload"
      }
    };
  }

  if (parsed.data.code.trim().toLowerCase() === "official_core") {
    return {
      status: 400,
      body: {
        success: false,
        code: "VALIDATION_ERROR",
        error: "Package code is reserved"
      }
    };
  }

  try {
    const created = await deps.brandResellerRepository.createPackage({
      id: (deps.createId ?? createIdDefault)(),
      resellerId: access.session.resellerId,
      code: parsed.data.code,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      listPriceAmount: parsed.data.listPriceAmount ?? null,
      listPriceCurrency: parsed.data.listPriceCurrency,
      billingPeriod: parsed.data.billingPeriod,
      entitlements: parsed.data.entitlements
    });

    await writeAudit(deps, {
      actorUserId: access.session.userId,
      actionKey: "reseller.package.create",
      entityType: "commercial_package",
      entityId: created.package.id,
      metadata: {
        resellerId: access.session.resellerId,
        code: created.package.code
      }
    });

    return { status: 201, body: { success: true, data: created } };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === "RESERVED_PACKAGE_CODE") {
      return {
        status: 400,
        body: {
          success: false,
          code: "VALIDATION_ERROR",
          error: "Package code is reserved"
        }
      };
    }
    if (/unique|duplicate/i.test(message)) {
      return {
        status: 409,
        body: {
          success: false,
          code: "CONFLICT",
          error: "Package code already exists for this reseller"
        }
      };
    }
    throw error;
  }
}

export async function patchResellerPackageEntitlements(
  session: AuthSession | null,
  packageId: string,
  body: unknown,
  deps: ResellerHandlerDeps
): Promise<HandlerResult<CommercialPackageWithEntitlements>> {
  const access = await asResellerPermission(session, deps, "packages");
  if (!access.ok) {
    return access.result;
  }

  const parsed = updateEntitlementsSchema.safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        success: false,
        code: "VALIDATION_ERROR",
        error: parsed.error.issues[0]?.message ?? "Invalid entitlements payload"
      }
    };
  }

  try {
    const existing = await deps.brandResellerRepository.getPackageWithEntitlements(
      packageId,
      access.session.resellerId
    );
    if (!existing || existing.package.code === "official_core") {
      return {
        status: 404,
        body: { success: false, code: "NOT_FOUND", error: "Package not found" }
      };
    }
    const updated = await deps.brandResellerRepository.updatePackageEntitlements({
      packageId,
      expectedResellerId: access.session.resellerId,
      entitlements: parsed.data.entitlements
    });

    await writeAudit(deps, {
      actorUserId: access.session.userId,
      actionKey: "reseller.package.entitlements_update",
      entityType: "commercial_package",
      entityId: packageId,
      metadata: {
        resellerId: access.session.resellerId,
        entitlements: parsed.data.entitlements
      }
    });

    return { status: 200, body: { success: true, data: updated } };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === "PACKAGE_RESELLER_MISMATCH") {
      return {
        status: 404,
        body: { success: false, code: "NOT_FOUND", error: "Package not found" }
      };
    }
    if (message === "COMMERCIAL_PACKAGE_NOT_FOUND") {
      return {
        status: 404,
        body: { success: false, code: "NOT_FOUND", error: "Package not found" }
      };
    }
    throw error;
  }
}

export async function listResellerProvisioningRequests(
  session: AuthSession | null,
  deps: ResellerHandlerDeps
): Promise<HandlerResult<ProvisioningRequest[]>> {
  const access = await asResellerPermission(session, deps, "commercial");
  if (!access.ok) {
    return access.result;
  }

  const rows = await deps.brandResellerRepository.listProvisioningRequests({
    resellerId: access.session.resellerId,
    limit: 100
  });
  return { status: 200, body: { success: true, data: rows } };
}

export async function createResellerProvisioningRequest(
  session: AuthSession | null,
  body: unknown,
  deps: ResellerHandlerDeps
): Promise<HandlerResult<ProvisioningRequest>> {
  const access = await asResellerPermission(session, deps, "customers");
  if (!access.ok) {
    return access.result;
  }

  const parsed = createProvisioningSchema.safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        success: false,
        code: "VALIDATION_ERROR",
        error: parsed.error.issues[0]?.message ?? "Invalid provisioning payload"
      }
    };
  }

  const pkg = await deps.brandResellerRepository.getPackageWithEntitlements(
    parsed.data.packageId,
    access.session.resellerId
  );
  if (!pkg || pkg.package.status !== "active" || pkg.package.code === "official_core") {
    return {
      status: 404,
      body: { success: false, code: "NOT_FOUND", error: "Package not found" }
    };
  }

  try {
    const created = await deps.brandResellerRepository.createProvisioningRequest({
      id: (deps.createId ?? createIdDefault)(),
      resellerId: access.session.resellerId,
      requestedByUserId: access.session.userId,
      organizationName: parsed.data.organizationName,
      packageId: parsed.data.packageId,
      contactEmail: parsed.data.contactEmail,
      contactName: parsed.data.contactName ?? null,
      adminRole: parsed.data.adminRole as ProvisioningAdminRole,
      notes: parsed.data.notes ?? null,
      idempotencyKey: parsed.data.idempotencyKey ?? null
    });

    await writeAudit(deps, {
      actorUserId: access.session.userId,
      actionKey: "reseller.provisioning.create",
      entityType: "provisioning_request",
      entityId: created.id,
      metadata: {
        resellerId: access.session.resellerId,
        packageId: created.packageId,
        organizationName: created.organizationName
      }
    });

    return { status: 201, body: { success: true, data: created } };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === "PACKAGE_RESELLER_MISMATCH" || message === "COMMERCIAL_PACKAGE_NOT_FOUND") {
      return {
        status: 404,
        body: { success: false, code: "NOT_FOUND", error: "Package not found" }
      };
    }
    throw error;
  }
}

export async function patchResellerCustomerSubscription(
  session: AuthSession | null,
  organizationId: string,
  body: unknown,
  deps: ResellerHandlerDeps
): Promise<HandlerResult<OrganizationSubscription>> {
  const access = await asResellerPermission(session, deps, "customers");
  if (!access.ok) {
    return access.result;
  }

  const parsed = patchSubscriptionSchema.safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        success: false,
        code: "VALIDATION_ERROR",
        error: parsed.error.issues[0]?.message ?? "Invalid subscription status"
      }
    };
  }

  const organization = await deps.brandResellerRepository.getOrganizationById(
    organizationId
  );
  if (!organization || organization.resellerId !== access.session.resellerId) {
    return {
      status: 404,
      body: { success: false, code: "NOT_FOUND", error: "Customer organization not found" }
    };
  }
  if (organization.orgKind && organization.orgKind !== "customer") {
    return {
      status: 409,
      body: {
        success: false,
        code: "CONFLICT",
        error: "Official operating organizations cannot be changed by commercial subscription controls"
      }
    };
  }

  // Never touch organizations.status — commercial subscription only.
  try {
    const updated = await deps.brandResellerRepository.updateSubscriptionStatus({
      organizationId,
      toStatus: parsed.data.status as OrganizationSubscriptionStatus,
      actor: "reseller_admin",
      updatedByUserId: access.session.userId
    });

    await writeAudit(deps, {
      actorUserId: access.session.userId,
      actionKey: "reseller.subscription.status",
      entityType: "organization_subscription",
      entityId: updated.id,
      metadata: {
        organizationId,
        resellerId: access.session.resellerId,
        status: updated.status
      }
    });

    return { status: 200, body: { success: true, data: updated } };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === "ORGANIZATION_SUBSCRIPTION_NOT_FOUND") {
      return {
        status: 404,
        body: { success: false, code: "NOT_FOUND", error: "Subscription not found" }
      };
    }
    if (message === "SUBSCRIPTION_STATUS_TRANSITION_DENIED") {
      return {
        status: 400,
        body: {
          success: false,
          code: "VALIDATION_ERROR",
          error: "Subscription status transition not allowed"
        }
      };
    }
    if (message === "OFFICIAL_ORGANIZATION_PROTECTED") {
      return {
        status: 409,
        body: {
          success: false,
          code: "CONFLICT",
          error: "Official operating organizations cannot be changed by commercial subscription controls"
        }
      };
    }
    throw error;
  }
}
