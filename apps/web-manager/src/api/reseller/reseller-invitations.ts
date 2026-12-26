import { randomUUID } from "crypto";
import { createHash, randomBytes } from "crypto";
import { z } from "zod";
import type { ApiResult, AuthSession, ResellerAdminAuthSession } from "@hhousing/api-contracts";
import type { BrandResellerRepository } from "@hhousing/data-access";
import type {
  ProvisioningAdminRole,
  ResellerCustomerInvitation
} from "@hhousing/domain";
import { canCreateCustomerInvitation } from "../../lib/brand/registration-policy";
import { requireResellerPermission } from "./reseller-access";
import type { ResellerHandlerDeps } from "./reseller-admin";

type HandlerResult<T> = { status: number; body: ApiResult<T> };

const createInvitationSchema = z.object({
  packageId: z.string().trim().min(1),
  organizationName: z.string().trim().min(1).max(200),
  contactEmail: z.string().trim().email().max(320),
  contactName: z.string().trim().max(200).nullable().optional(),
  adminRole: z.enum(["operator"]).default("operator")
});

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function buildExpiryIso(daysFromNow: number): string {
  return new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000).toISOString();
}

function buildActivationLink(baseUrl: string, token: string): string {
  const separator = baseUrl.includes("?") ? "&" : "?";
  return `${baseUrl}${separator}token=${encodeURIComponent(token)}`;
}

async function asResellerPermission(
  session: AuthSession | null,
  deps: ResellerHandlerDeps,
  permission?: "commercial" | "customers"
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
      entityType: "reseller_customer_invitation",
      entityId: input.entityId,
      metadata: input.metadata ?? {}
    });
  } catch {
    // non-blocking
  }
}

function invitationIsUsable(invitation: ResellerCustomerInvitation): boolean {
  if (invitation.status !== "pending" || invitation.revokedAtIso) {
    return false;
  }
  const expiresAt = new Date(invitation.expiresAtIso);
  return !Number.isNaN(expiresAt.getTime()) && expiresAt.getTime() > Date.now();
}

export type ResellerInvitationCreateOutput = {
  invitation: ResellerCustomerInvitation;
  activationLink: string;
  rawToken?: string;
};

export async function listInvitationsHandler(
  session: AuthSession | null,
  deps: ResellerHandlerDeps
): Promise<HandlerResult<ResellerCustomerInvitation[]>> {
  const access = await asResellerPermission(session, deps, "commercial");
  if (!access.ok) {
    return access.result;
  }

  const invitations = await deps.brandResellerRepository.listResellerCustomerInvitations(
    access.session.resellerId
  );
  return { status: 200, body: { success: true, data: invitations } };
}

export async function createInvitationHandler(
  session: AuthSession | null,
  body: unknown,
  deps: ResellerHandlerDeps & {
    inviteLinkBaseUrl: string;
    sendInvitationEmail?: (input: {
      to: string;
      organizationName: string;
      activationLink: string;
      brandId: string;
    }) => Promise<void>;
  }
): Promise<HandlerResult<ResellerInvitationCreateOutput>> {
  const access = await asResellerPermission(session, deps, "customers");
  if (!access.ok) {
    return access.result;
  }

  const parsed = createInvitationSchema.safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        success: false,
        code: "VALIDATION_ERROR",
        error: parsed.error.issues[0]?.message ?? "Invalid invitation payload"
      }
    };
  }

  const reseller = await deps.brandResellerRepository.getResellerById(
    access.session.resellerId
  );
  if (!canCreateCustomerInvitation({ reseller })) {
    return {
      status: 403,
      body: {
        success: false,
        code: "FORBIDDEN",
        error: "Customer invitations are not enabled for this reseller registration policy"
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

  const expiresAtIso = buildExpiryIso(7);
  let created: { invitation: ResellerCustomerInvitation; rawToken: string };
  try {
    created = await deps.brandResellerRepository.createResellerCustomerInvitation({
      id: (deps.createId ?? randomUUID)(),
      resellerId: access.session.resellerId,
      brandId: access.session.brandId,
      packageId: parsed.data.packageId,
      organizationName: parsed.data.organizationName,
      contactEmail: parsed.data.contactEmail,
      contactName: parsed.data.contactName ?? null,
      adminRole: parsed.data.adminRole as ProvisioningAdminRole,
      expiresAtIso,
      createdByUserId: access.session.userId
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === "COMMERCIAL_PACKAGE_NOT_FOUND") {
      return {
        status: 404,
        body: { success: false, code: "NOT_FOUND", error: "Package not found" }
      };
    }
    throw error;
  }

  const activationLink = buildActivationLink(deps.inviteLinkBaseUrl, created.rawToken);
  let emailSent = false;
  if (deps.sendInvitationEmail) {
    try {
      await deps.sendInvitationEmail({
        to: created.invitation.contactEmail,
        organizationName: created.invitation.organizationName,
        activationLink,
        brandId: access.session.brandId
      });
      emailSent = true;
    } catch {
      emailSent = false;
    }
  }

  await writeAudit(deps, {
    actorUserId: access.session.userId,
    actionKey: "reseller.invitation.create",
    entityId: created.invitation.id,
    metadata: {
      resellerId: access.session.resellerId,
      packageId: parsed.data.packageId,
      contactEmail: parsed.data.contactEmail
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

export async function revokeInvitationHandler(
  session: AuthSession | null,
  invitationId: string,
  deps: ResellerHandlerDeps
): Promise<HandlerResult<ResellerCustomerInvitation>> {
  const access = await asResellerPermission(session, deps, "customers");
  if (!access.ok) {
    return access.result;
  }

  try {
    const revoked = await deps.brandResellerRepository.revokeResellerCustomerInvitation(
      invitationId,
      access.session.resellerId
    );

    await writeAudit(deps, {
      actorUserId: access.session.userId,
      actionKey: "reseller.invitation.revoke",
      entityId: invitationId,
      metadata: { resellerId: access.session.resellerId }
    });

    return { status: 200, body: { success: true, data: revoked } };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (
      message === "RESELLER_CUSTOMER_INVITATION_RESELLER_MISMATCH"
      || message === "RESELLER_CUSTOMER_INVITATION_NOT_FOUND"
    ) {
      return {
        status: 404,
        body: { success: false, code: "NOT_FOUND", error: "Invitation not found" }
      };
    }
    if (message === "RESELLER_CUSTOMER_INVITATION_NOT_REVOCABLE") {
      return {
        status: 400,
        body: {
          success: false,
          code: "VALIDATION_ERROR",
          error: "Only pending invitations can be revoked"
        }
      };
    }
    throw error;
  }
}

export async function resendInvitationHandler(
  session: AuthSession | null,
  invitationId: string,
  deps: ResellerHandlerDeps & {
    inviteLinkBaseUrl: string;
    sendInvitationEmail?: (input: {
      to: string;
      organizationName: string;
      activationLink: string;
      brandId: string;
    }) => Promise<void>;
  }
): Promise<HandlerResult<ResellerInvitationCreateOutput>> {
  const access = await asResellerPermission(session, deps, "customers");
  if (!access.ok) {
    return access.result;
  }

  try {
    const refreshed = await deps.brandResellerRepository.refreshResellerCustomerInvitationToken({
      id: invitationId,
      expectedResellerId: access.session.resellerId,
      expiresAtIso: buildExpiryIso(7)
    });
    const activationLink = buildActivationLink(deps.inviteLinkBaseUrl, refreshed.rawToken);
    let emailSent = false;
    if (deps.sendInvitationEmail) {
      try {
        await deps.sendInvitationEmail({
          to: refreshed.invitation.contactEmail,
          organizationName: refreshed.invitation.organizationName,
          activationLink,
          brandId: access.session.brandId
        });
        emailSent = true;
      } catch {
        emailSent = false;
      }
    }

    await writeAudit(deps, {
      actorUserId: access.session.userId,
      actionKey: "reseller.invitation.resend",
      entityId: invitationId,
      metadata: { resellerId: access.session.resellerId }
    });

    return {
      status: 200,
      body: {
        success: true,
        data: {
          invitation: refreshed.invitation,
          activationLink,
          ...(emailSent ? {} : { rawToken: refreshed.rawToken })
        }
      }
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (
      message === "RESELLER_CUSTOMER_INVITATION_NOT_FOUND"
      || message === "RESELLER_CUSTOMER_INVITATION_RESELLER_MISMATCH"
    ) {
      return {
        status: 404,
        body: { success: false, code: "NOT_FOUND", error: "Invitation not found" }
      };
    }
    if (message === "RESELLER_CUSTOMER_INVITATION_NOT_RESENDABLE") {
      return {
        status: 400,
        body: {
          success: false,
          code: "VALIDATION_ERROR",
          error: "Only pending invitations can be resent"
        }
      };
    }
    throw error;
  }
}

export type ResellerCustomerInvitationPreview = {
  organizationName: string;
  contactEmail: string;
  brandDisplayName: string;
  expiresAtIso: string;
};

export async function validateResellerCustomerInvitation(
  token: string | null | undefined,
  deps: {
    brandResellerRepository: BrandResellerRepository;
    requestBrandId: string | null;
  }
): Promise<HandlerResult<{ invitation: ResellerCustomerInvitationPreview }>> {
  const trimmed = token?.trim();
  if (!trimmed) {
    return {
      status: 400,
      body: { success: false, code: "VALIDATION_ERROR", error: "token is required" }
    };
  }

  const invitation = await deps.brandResellerRepository.getResellerCustomerInvitationByTokenHash(
    hashToken(trimmed)
  );
  if (!invitation || !invitationIsUsable(invitation)) {
    return {
      status: 404,
      body: { success: false, code: "NOT_FOUND", error: "Invitation not found or expired" }
    };
  }

  if (deps.requestBrandId && deps.requestBrandId !== invitation.brandId) {
    return {
      status: 403,
      body: {
        success: false,
        code: "FORBIDDEN",
        error: "Invitation is not valid for this site"
      }
    };
  }

  const reseller = await deps.brandResellerRepository.getResellerById(invitation.resellerId);
  if (!canCreateCustomerInvitation({ reseller })) {
    return {
      status: 403,
      body: {
        success: false,
        code: "FORBIDDEN",
        error: "Customer invitations are not enabled for this reseller registration policy"
      }
    };
  }

  const brand = await deps.brandResellerRepository.getBrandById(invitation.brandId);
  return {
    status: 200,
    body: {
      success: true,
      data: {
        invitation: {
          organizationName: invitation.organizationName,
          contactEmail: invitation.contactEmail,
          brandDisplayName: brand?.displayName ?? "Site",
          expiresAtIso: invitation.expiresAtIso
        }
      }
    }
  };
}

const acceptBodySchema = z.object({
  token: z.string().trim().min(1)
});

export type AcceptResellerCustomerInvitationOutput = {
  organizationId: string;
  alreadyAccepted: boolean;
};

export async function acceptResellerCustomerInvitationHandler(
  body: unknown,
  session: AuthSession | null,
  deps: {
    brandResellerRepository: BrandResellerRepository;
    requestBrandId: string | null;
    userId: string;
    userEmail: string | null | undefined;
    createId?: () => string;
  }
): Promise<HandlerResult<AcceptResellerCustomerInvitationOutput>> {
  if (session === null) {
    return {
      status: 401,
      body: { success: false, code: "UNAUTHORIZED", error: "Authentication required" }
    };
  }

  const parsed = acceptBodySchema.safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        success: false,
        code: "VALIDATION_ERROR",
        error: parsed.error.issues[0]?.message ?? "Invalid payload"
      }
    };
  }

  if (session.userId !== deps.userId) {
    return {
      status: 403,
      body: { success: false, code: "FORBIDDEN", error: "Session mismatch" }
    };
  }

  const tokenHash = hashToken(parsed.data.token);
  const preview = await deps.brandResellerRepository.getResellerCustomerInvitationByTokenHash(
    tokenHash
  );
  if (!preview) {
    return {
      status: 404,
      body: { success: false, code: "NOT_FOUND", error: "Invitation not found or expired" }
    };
  }

  if (deps.requestBrandId && deps.requestBrandId !== preview.brandId) {
    return {
      status: 403,
      body: {
        success: false,
        code: "FORBIDDEN",
        error: "Invitation is not valid for this site"
      }
    };
  }

  const reseller = await deps.brandResellerRepository.getResellerById(preview.resellerId);
  if (!canCreateCustomerInvitation({ reseller })) {
    return {
      status: 403,
      body: {
        success: false,
        code: "FORBIDDEN",
        error: "Customer invitations are not enabled for this reseller registration policy"
      }
    };
  }

  const sessionEmail = deps.userEmail?.trim().toLowerCase() ?? null;
  const invitationEmail = preview.contactEmail.trim().toLowerCase();
  if (!sessionEmail) {
    return {
      status: 403,
      body: {
        success: false,
        code: "FORBIDDEN",
        error: "Signed-in account must have an email matching the invitation"
      }
    };
  }
  if (sessionEmail !== invitationEmail) {
    return {
      status: 403,
      body: {
        success: false,
        code: "FORBIDDEN",
        error: "Signed-in email does not match the invitation contact email"
      }
    };
  }

  const createId = deps.createId ?? randomUUID;

  try {
    const result = await deps.brandResellerRepository.acceptResellerCustomerInvitation({
      tokenHash,
      expectedBrandId: preview.brandId,
      adminUserId: deps.userId,
      organizationId: createId(),
      membershipId: createId(),
      subscriptionId: createId()
    });

    return {
      status: 200,
      body: {
        success: true,
        data: {
          organizationId: result.organization.id,
          alreadyAccepted: result.alreadyAccepted
        }
      }
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === "RESELLER_CUSTOMER_INVITATION_NOT_FOUND" || message === "RESELLER_CUSTOMER_INVITATION_NOT_PENDING") {
      return {
        status: 404,
        body: { success: false, code: "NOT_FOUND", error: "Invitation not found or already used" }
      };
    }
    if (message === "RESELLER_CUSTOMER_INVITATION_BRAND_MISMATCH") {
      return {
        status: 403,
        body: { success: false, code: "FORBIDDEN", error: "Invitation is not valid for this site" }
      };
    }
    if (
      message === "RESELLER_CUSTOMER_INVITATION_EXPIRED"
      || message === "RESELLER_CUSTOMER_INVITATION_REVOKED"
    ) {
      return {
        status: 404,
        body: { success: false, code: "NOT_FOUND", error: "Invitation not found or expired" }
      };
    }
    if (message === "ORGANIZATION_ALREADY_EXISTS") {
      return {
        status: 409,
        body: {
          success: false,
          code: "CONFLICT",
          error: "An organization with this name already exists"
        }
      };
    }
    if (message === "RESELLER_CUSTOMER_INVITATION_ADMIN_MISMATCH") {
      return {
        status: 403,
        body: {
          success: false,
          code: "FORBIDDEN",
          error: "This invitation was already accepted by another user"
        }
      };
    }
    throw error;
  }
}

export function hashResellerInvitationTokenForTests(token: string): string {
  return hashToken(token);
}

export function generateResellerInvitationTokenForTests(): string {
  return randomBytes(24).toString("hex");
}