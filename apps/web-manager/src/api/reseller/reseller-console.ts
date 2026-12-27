import { createHash, randomUUID } from "crypto";
import { z } from "zod";
import type { ApiResult, AuthSession } from "@hhousing/api-contracts";
import type {
  ResellerAuditLogRecord,
  ResellerCommercialReport,
  ResellerCustomerDetail,
  ResellerDashboardStats
} from "@hhousing/data-access";
import {
  DEFAULT_RESELLER_ADMIN_PERMISSIONS,
  FULL_RESELLER_ADMIN_PERMISSIONS,
  normalizeResellerAdminPermissions,
  resellerAdminHasPermission,
  type CommercialPackage,
  type OrganizationSubscription,
  type Reseller,
  type ResellerAdminAssignment,
  type ResellerAdminInvitation,
  type ResellerAdminPermissions
} from "@hhousing/domain";
import type { ResellerHandlerDeps } from "./reseller-admin";
import { requireAnyResellerPermission, requireResellerPermission } from "./reseller-access";

type HandlerResult<T> = { status: number; body: ApiResult<T> };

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
    // non-blocking
  }
}

const permissionsSchema = z.object({
  commercial: z.boolean(),
  customers: z.boolean(),
  packages: z.boolean(),
  reports: z.boolean(),
  settings: z.boolean(),
  admins: z.boolean()
});

const inviteAdminSchema = z.object({
  email: z.string().trim().email().max(320),
  permissions: permissionsSchema.optional()
});

const updatePackageSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  status: z.enum(["active", "retired"]).optional(),
  isDefault: z.boolean().optional(),
  listPriceAmount: z.number().min(0).nullable().optional(),
  listPriceCurrency: z.enum(["USD", "CDF"]).optional(),
  billingPeriod: z.enum(["monthly", "yearly"]).optional()
});

const assignPackageSchema = z.object({
  packageId: z.string().trim().min(1)
});

const updateResellerSchema = z.object({
  displayName: z.string().trim().min(1).max(200).optional(),
  legalName: z.string().trim().max(200).nullable().optional(),
  contactEmail: z.string().trim().email().max(320).nullable().optional(),
  contactPhone: z.string().trim().max(50).nullable().optional(),
  contactWhatsapp: z.string().trim().max(50).nullable().optional(),
  websiteUrl: z.string().trim().max(300).nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
  city: z.string().trim().max(120).nullable().optional(),
  country: z.string().trim().max(120).nullable().optional(),
  primaryColor: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/).nullable().optional(),
  logoUrl: z
    .string()
    .trim()
    .max(1000)
    .refine((value) => value === "" || value.startsWith("https://"), "Logo URL must use https")
    .nullable()
    .optional(),
  logoDarkUrl: z
    .string()
    .trim()
    .max(1000)
    .refine((value) => value === "" || value.startsWith("https://"), "Logo URL must use https")
    .nullable()
    .optional(),
  faviconUrl: z
    .string()
    .trim()
    .max(1000)
    .refine((value) => value === "" || value.startsWith("https://"), "Favicon URL must use https")
    .nullable()
    .optional(),
  supportEmail: z.string().trim().email().max(320).nullable().optional(),
  supportPhone: z.string().trim().max(50).nullable().optional(),
  supportHours: z.string().trim().max(200).nullable().optional(),
  customerRegistrationMode: z.enum(["public", "invitation_only", "both"]).optional(),
  defaultPackageId: z.string().trim().min(1).optional()
});

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function getResellerDashboard(
  session: AuthSession | null,
  deps: ResellerHandlerDeps
): Promise<HandlerResult<ResellerDashboardStats>> {
  const access = await requireResellerPermission(session, deps, "commercial");
  if (!access.ok) {
    return access.result;
  }
  const stats = await deps.brandResellerRepository.getResellerDashboardStats(
    access.data.session.resellerId
  );
  return { status: 200, body: { success: true, data: stats } };
}

export async function getResellerCustomer(
  session: AuthSession | null,
  organizationId: string,
  deps: ResellerHandlerDeps
): Promise<HandlerResult<ResellerCustomerDetail>> {
  const access = await requireResellerPermission(session, deps, "commercial");
  if (!access.ok) {
    return access.result;
  }
  const detail = await deps.brandResellerRepository.getResellerCustomerDetail(
    access.data.session.resellerId,
    organizationId
  );
  if (!detail) {
    return {
      status: 404,
      body: { success: false, code: "NOT_FOUND", error: "Customer organization not found" }
    };
  }
  return { status: 200, body: { success: true, data: detail } };
}

export async function patchResellerCustomerPackage(
  session: AuthSession | null,
  organizationId: string,
  body: unknown,
  deps: ResellerHandlerDeps
): Promise<HandlerResult<OrganizationSubscription>> {
  const access = await requireResellerPermission(session, deps, "customers");
  if (!access.ok) {
    return access.result;
  }
  const parsed = assignPackageSchema.safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: { success: false, code: "VALIDATION_ERROR", error: "Invalid package assignment" }
    };
  }
  try {
    const updated = await deps.brandResellerRepository.assignCustomerPackage({
      organizationId,
      expectedResellerId: access.data.session.resellerId,
      packageId: parsed.data.packageId,
      updatedByUserId: access.data.session.userId
    });
    await writeAudit(deps, {
      actorUserId: access.data.session.userId,
      actionKey: "reseller.subscription.package",
      entityType: "organization_subscription",
      entityId: updated.id,
      metadata: {
        resellerId: access.data.session.resellerId,
        organizationId,
        packageId: parsed.data.packageId
      }
    });
    return { status: 200, body: { success: true, data: updated } };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (
      message === "CUSTOMER_ORGANIZATION_NOT_FOUND"
      || message === "COMMERCIAL_PACKAGE_NOT_FOUND"
      || message === "ORGANIZATION_SUBSCRIPTION_NOT_FOUND"
    ) {
      return {
        status: 404,
        body: { success: false, code: "NOT_FOUND", error: "Customer or package not found" }
      };
    }
    if (message === "OFFICIAL_ORGANIZATION_PROTECTED") {
      return {
        status: 409,
        body: {
          success: false,
          code: "CONFLICT",
          error: "Official operating organizations cannot be changed by commercial controls"
        }
      };
    }
    throw error;
  }
}

export async function patchResellerPackage(
  session: AuthSession | null,
  packageId: string,
  body: unknown,
  deps: ResellerHandlerDeps
): Promise<HandlerResult<{ package: CommercialPackage }>> {
  const access = await requireResellerPermission(session, deps, "packages");
  if (!access.ok) {
    return access.result;
  }
  const parsed = updatePackageSchema.safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: { success: false, code: "VALIDATION_ERROR", error: "Invalid package payload" }
    };
  }
  try {
    const updated = await deps.brandResellerRepository.updatePackage({
      packageId,
      expectedResellerId: access.data.session.resellerId,
      ...parsed.data
    });
    await writeAudit(deps, {
      actorUserId: access.data.session.userId,
      actionKey: "reseller.package.update",
      entityType: "commercial_package",
      entityId: packageId,
      metadata: {
        resellerId: access.data.session.resellerId,
        ...parsed.data
      }
    });
    return { status: 200, body: { success: true, data: { package: updated.package } } };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === "COMMERCIAL_PACKAGE_NOT_FOUND" || message === "PACKAGE_RESELLER_MISMATCH") {
      return {
        status: 404,
        body: { success: false, code: "NOT_FOUND", error: "Package not found" }
      };
    }
    if (
      message === "DEFAULT_PACKAGE_CANNOT_BE_RETIRED"
      || message === "DEFAULT_PACKAGE_MUST_BE_ACTIVE"
    ) {
      return {
        status: 409,
        body: { success: false, code: "CONFLICT", error: message }
      };
    }
    throw error;
  }
}

export async function listResellerStaff(
  session: AuthSession | null,
  deps: ResellerHandlerDeps
): Promise<
  HandlerResult<{
    admins: ResellerAdminAssignment[];
    invitations: ResellerAdminInvitation[];
  }>
> {
  const access = await requireResellerPermission(session, deps, "admins");
  if (!access.ok) {
    return access.result;
  }
  const [admins, invitations] = await Promise.all([
    deps.brandResellerRepository.listResellerAdmins(access.data.session.resellerId),
    deps.brandResellerRepository.listResellerAdminInvitations(access.data.session.resellerId)
  ]);
  return { status: 200, body: { success: true, data: { admins, invitations } } };
}

export async function inviteResellerStaff(
  session: AuthSession | null,
  body: unknown,
  deps: ResellerHandlerDeps & {
    inviteLinkBaseUrl: string;
    sendInvitationEmail?: (input: {
      to: string;
      activationLink: string;
      brandId: string;
    }) => Promise<void>;
  }
): Promise<
  HandlerResult<{
    invitation: ResellerAdminInvitation;
    activationLink: string;
    rawToken?: string;
  }>
> {
  const access = await requireResellerPermission(session, deps, "admins");
  if (!access.ok) {
    return access.result;
  }
  const parsed = inviteAdminSchema.safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: { success: false, code: "VALIDATION_ERROR", error: "Invalid administrator invitation" }
    };
  }

  const requested = parsed.data.permissions
    ? normalizeResellerAdminPermissions(parsed.data.permissions)
    : DEFAULT_RESELLER_ADMIN_PERMISSIONS;
  const actor = access.data.assignment;
  const permissions: ResellerAdminPermissions = actor.isPrincipal
    ? requested
    : {
        commercial: requested.commercial && actor.permissions.commercial,
        customers: requested.customers && actor.permissions.customers,
        packages: requested.packages && actor.permissions.packages,
        reports: requested.reports && actor.permissions.reports,
        settings: requested.settings && actor.permissions.settings,
        admins: requested.admins && actor.permissions.admins
      };

  const created = await deps.brandResellerRepository.createResellerAdminInvitation({
    id: randomUUID(),
    resellerId: access.data.session.resellerId,
    brandId: access.data.session.brandId,
    contactEmail: parsed.data.email,
    permissions,
    expiresAtIso: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    createdByUserId: access.data.session.userId
  });

  const activationLink = `${deps.inviteLinkBaseUrl}${
    deps.inviteLinkBaseUrl.includes("?") ? "&" : "?"
  }token=${encodeURIComponent(created.rawToken)}`;

  let emailSent = false;
  if (deps.sendInvitationEmail) {
    try {
      await deps.sendInvitationEmail({
        to: created.invitation.contactEmail,
        activationLink,
        brandId: access.data.session.brandId
      });
      emailSent = true;
    } catch {
      emailSent = false;
    }
  }

  await writeAudit(deps, {
    actorUserId: access.data.session.userId,
    actionKey: "reseller.admin.invite",
    entityType: "reseller_admin_invitation",
    entityId: created.invitation.id,
    metadata: {
      resellerId: access.data.session.resellerId,
      contactEmail: created.invitation.contactEmail
    }
  });

  return {
    status: 201,
    body: {
      success: true,
      data: {
        invitation: created.invitation,
        activationLink,
        ...(emailSent ? {} : { rawToken: created.rawToken })
      }
    }
  };
}

export async function patchResellerStaffPermissions(
  session: AuthSession | null,
  userId: string,
  body: unknown,
  deps: ResellerHandlerDeps
): Promise<HandlerResult<ResellerAdminAssignment>> {
  const access = await requireResellerPermission(session, deps, "admins");
  if (!access.ok) {
    return access.result;
  }
  const parsed = permissionsSchema.safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: { success: false, code: "VALIDATION_ERROR", error: "Invalid permissions" }
    };
  }
  if (userId === access.data.session.userId && !access.data.assignment.isPrincipal) {
    return {
      status: 403,
      body: {
        success: false,
        code: "FORBIDDEN",
        error: "Administrators cannot change their own permissions"
      }
    };
  }
  const requested = normalizeResellerAdminPermissions(parsed.data);
  const actor = access.data.assignment;
  const permissions = actor.isPrincipal
    ? requested
    : {
        commercial: requested.commercial && actor.permissions.commercial,
        customers: requested.customers && actor.permissions.customers,
        packages: requested.packages && actor.permissions.packages,
        reports: requested.reports && actor.permissions.reports,
        settings: requested.settings && actor.permissions.settings,
        admins: requested.admins && actor.permissions.admins
      };
  try {
    const updated = await deps.brandResellerRepository.updateResellerAdminPermissions({
      userId,
      resellerId: access.data.session.resellerId,
      permissions
    });
    await writeAudit(deps, {
      actorUserId: access.data.session.userId,
      actionKey: "reseller.admin.permissions",
      entityType: "reseller_admin",
      entityId: userId,
      metadata: { resellerId: access.data.session.resellerId, permissions }
    });
    return { status: 200, body: { success: true, data: updated } };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === "RESELLER_ADMIN_NOT_FOUND") {
      return {
        status: 404,
        body: { success: false, code: "NOT_FOUND", error: "Administrator not found" }
      };
    }
    if (message === "RESELLER_PRINCIPAL_PROTECTED") {
      return {
        status: 409,
        body: {
          success: false,
          code: "CONFLICT",
          error: "The designated principal cannot be modified"
        }
      };
    }
    throw error;
  }
}

export async function revokeResellerStaff(
  session: AuthSession | null,
  userId: string,
  deps: ResellerHandlerDeps
): Promise<HandlerResult<{ userId: string }>> {
  const access = await requireResellerPermission(session, deps, "admins");
  if (!access.ok) {
    return access.result;
  }
  try {
    await deps.brandResellerRepository.revokeResellerAdmin({
      userId,
      resellerId: access.data.session.resellerId
    });
    await writeAudit(deps, {
      actorUserId: access.data.session.userId,
      actionKey: "reseller.admin.revoke",
      entityType: "reseller_admin",
      entityId: userId,
      metadata: { resellerId: access.data.session.resellerId }
    });
    return { status: 200, body: { success: true, data: { userId } } };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === "RESELLER_ADMIN_NOT_FOUND") {
      return {
        status: 404,
        body: { success: false, code: "NOT_FOUND", error: "Administrator not found" }
      };
    }
    if (
      message === "RESELLER_PRINCIPAL_PROTECTED"
      || message === "LAST_RESELLER_ADMIN_PROTECTED"
    ) {
      return {
        status: 409,
        body: { success: false, code: "CONFLICT", error: message }
      };
    }
    throw error;
  }
}

export async function revokeResellerStaffInvitation(
  session: AuthSession | null,
  invitationId: string,
  deps: ResellerHandlerDeps
): Promise<HandlerResult<ResellerAdminInvitation>> {
  const access = await requireResellerPermission(session, deps, "admins");
  if (!access.ok) {
    return access.result;
  }
  try {
    const revoked = await deps.brandResellerRepository.revokeResellerAdminInvitation(
      invitationId,
      access.data.session.resellerId
    );
    await writeAudit(deps, {
      actorUserId: access.data.session.userId,
      actionKey: "reseller.admin.invite_revoke",
      entityType: "reseller_admin_invitation",
      entityId: invitationId,
      metadata: { resellerId: access.data.session.resellerId }
    });
    return { status: 200, body: { success: true, data: revoked } };
  } catch {
    return {
      status: 404,
      body: { success: false, code: "NOT_FOUND", error: "Invitation not found" }
    };
  }
}

export async function validateResellerAdminInvitation(
  token: string | null | undefined,
  deps: {
    brandResellerRepository: ResellerHandlerDeps["brandResellerRepository"];
    requestBrandId: string | null;
  }
): Promise<
  HandlerResult<{
    contactEmail: string;
    brandId: string;
    expiresAtIso: string;
  }>
> {
  const trimmed = token?.trim();
  if (!trimmed) {
    return {
      status: 400,
      body: { success: false, code: "VALIDATION_ERROR", error: "token is required" }
    };
  }
  const invitation = await deps.brandResellerRepository.getResellerAdminInvitationByTokenHash(
    hashToken(trimmed)
  );
  if (
    !invitation
    || invitation.status !== "pending"
    || invitation.revokedAtIso
    || new Date(invitation.expiresAtIso).getTime() <= Date.now()
  ) {
    return {
      status: 404,
      body: { success: false, code: "NOT_FOUND", error: "Invitation not found or expired" }
    };
  }
  if (deps.requestBrandId && deps.requestBrandId !== invitation.brandId) {
    return {
      status: 403,
      body: { success: false, code: "FORBIDDEN", error: "Invitation is not valid for this site" }
    };
  }
  return {
    status: 200,
    body: {
      success: true,
      data: {
        contactEmail: invitation.contactEmail,
        brandId: invitation.brandId,
        expiresAtIso: invitation.expiresAtIso
      }
    }
  };
}

export async function acceptResellerAdminInvitationHandler(
  userId: string | null,
  body: unknown,
  deps: {
    brandResellerRepository: ResellerHandlerDeps["brandResellerRepository"];
    requestBrandId: string | null;
    createPlatformAuditLog?: ResellerHandlerDeps["createPlatformAuditLog"];
    isUserSuspended?: (userId: string) => Promise<boolean>;
  }
): Promise<HandlerResult<ResellerAdminAssignment>> {
  if (!userId) {
    return {
      status: 401,
      body: { success: false, code: "UNAUTHORIZED", error: "Authentication required" }
    };
  }
  if (deps.isUserSuspended && (await deps.isUserSuspended(userId))) {
    return {
      status: 403,
      body: { success: false, code: "FORBIDDEN", error: "Account is suspended" }
    };
  }
  const parsed = z.object({ token: z.string().trim().min(1) }).safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: { success: false, code: "VALIDATION_ERROR", error: "token is required" }
    };
  }
  if (!deps.requestBrandId) {
    return {
      status: 403,
      body: { success: false, code: "FORBIDDEN", error: "Invitation is not valid for this site" }
    };
  }
  try {
    const assignment = await deps.brandResellerRepository.acceptResellerAdminInvitation({
      tokenHash: hashToken(parsed.data.token),
      userId,
      expectedBrandId: deps.requestBrandId
    });
    if (deps.createPlatformAuditLog) {
      try {
        await deps.createPlatformAuditLog({
          id: randomUUID(),
          actorUserId: userId,
          actionKey: "reseller.admin.accept",
          entityType: "reseller_admin",
          entityId: userId,
          metadata: { resellerId: assignment.resellerId }
        });
      } catch {
        // non-blocking
      }
    }
    return { status: 200, body: { success: true, data: assignment } };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === "RESELLER_ADMIN_INVITATION_EMAIL_MISMATCH") {
      return {
        status: 403,
        body: {
          success: false,
          code: "FORBIDDEN",
          error: "Signed-in email does not match the invitation"
        }
      };
    }
    if (message === "RESELLER_ADMIN_INVITATION_BRAND_MISMATCH") {
      return {
        status: 403,
        body: { success: false, code: "FORBIDDEN", error: "Invitation is not valid for this site" }
      };
    }
    return {
      status: 404,
      body: { success: false, code: "NOT_FOUND", error: "Invitation not found or expired" }
    };
  }
}

export async function getResellerSettings(
  session: AuthSession | null,
  deps: ResellerHandlerDeps
): Promise<HandlerResult<Reseller>> {
  const access = await requireResellerPermission(session, deps, "settings");
  if (!access.ok) {
    return access.result;
  }
  const reseller = await deps.brandResellerRepository.getResellerById(
    access.data.session.resellerId
  );
  if (!reseller) {
    return {
      status: 404,
      body: { success: false, code: "NOT_FOUND", error: "Reseller not found" }
    };
  }
  return { status: 200, body: { success: true, data: reseller } };
}

export async function patchResellerSettings(
  session: AuthSession | null,
  body: unknown,
  deps: ResellerHandlerDeps
): Promise<HandlerResult<Reseller>> {
  const access = await requireResellerPermission(session, deps, "settings");
  if (!access.ok) {
    return access.result;
  }
  const parsed = updateResellerSchema.safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        success: false,
        code: "VALIDATION_ERROR",
        error: parsed.error.issues[0]?.message ?? "Invalid settings payload"
      }
    };
  }
  const { defaultPackageId, ...profile } = parsed.data;
  const updated = await deps.brandResellerRepository.updateResellerProfile({
    resellerId: access.data.session.resellerId,
    ...profile
  });
  if (defaultPackageId) {
    await deps.brandResellerRepository.setResellerDefaultPackage({
      resellerId: access.data.session.resellerId,
      packageId: defaultPackageId
    });
  }
  await writeAudit(deps, {
    actorUserId: access.data.session.userId,
    actionKey: "reseller.settings.update",
    entityType: "reseller",
    entityId: access.data.session.resellerId,
    metadata: { resellerId: access.data.session.resellerId }
  });
  const reseller = await deps.brandResellerRepository.getResellerById(
    access.data.session.resellerId
  );
  return { status: 200, body: { success: true, data: reseller ?? updated } };
}

export async function getResellerReport(
  session: AuthSession | null,
  deps: ResellerHandlerDeps
): Promise<HandlerResult<ResellerCommercialReport>> {
  const access = await requireResellerPermission(session, deps, "reports");
  if (!access.ok) {
    return access.result;
  }
  const report = await deps.brandResellerRepository.getResellerCommercialReport(
    access.data.session.resellerId
  );
  return { status: 200, body: { success: true, data: report } };
}

export async function listResellerActivity(
  session: AuthSession | null,
  deps: ResellerHandlerDeps,
  query?: { actionKey?: string | null; limit?: number }
): Promise<HandlerResult<ResellerAuditLogRecord[]>> {
  const access = await requireAnyResellerPermission(session, deps, [
    "commercial",
    "reports",
    "admins"
  ]);
  if (!access.ok) {
    return access.result;
  }
  const rows = await deps.brandResellerRepository.listResellerAuditLogs({
    resellerId: access.data.session.resellerId,
    actionKey: query?.actionKey,
    limit: query?.limit
  });
  return { status: 200, body: { success: true, data: rows } };
}

export function resellerReportToCsv(report: ResellerCommercialReport): string {
  const header = [
    "organizationId",
    "organizationName",
    "packageName",
    "subscriptionStatus",
    "propertyCount",
    "unitCount"
  ];
  const lines = [
    header.join(","),
    ...report.customers.map((row) =>
      [
        row.organizationId,
        JSON.stringify(row.organizationName),
        JSON.stringify(row.packageName),
        row.subscriptionStatus,
        String(row.propertyCount),
        String(row.unitCount)
      ].join(",")
    )
  ];
  return `${lines.join("\n")}\n`;
}

export { FULL_RESELLER_ADMIN_PERMISSIONS, resellerAdminHasPermission };
