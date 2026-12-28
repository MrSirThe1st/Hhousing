import { z } from "zod";
import { tenantInviteUrl } from "../../lib/notifications/tenant-links";
import {
  Permission,
  parseAcceptTenantInvitationInput,
  type AcceptTenantInvitationOutput,
  type CreateTenantInvitationOutput,
  type NotificationChannel,
  type NotificationChannelDeliveryStatus,
  type TenantInvitationPreview,
  type ValidateTenantInvitationOutput,
  type ApiResult,
  type AuthSession
} from "@hhousing/api-contracts";
import type { AuthRepository, OrganizationPropertyUnitRepository, TenantLeaseRepository } from "@hhousing/data-access";
import type { Organization } from "@hhousing/domain";
import { createHash, createHmac, randomBytes, randomUUID } from "crypto";
import { logOperatorAuditEvent } from "../audit-log";
import { requirePermission, type TeamPermissionRepository } from "../organizations/permissions";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../shared";
import { dispatchDualChannelNotification } from "../../lib/notifications/dispatch";
import { getDefaultNotificationChannels } from "../../lib/notifications/channels";
import { communicationPhone } from "../../lib/whatsapp/tenant-consent";
import type { TenantInvitationWhatsAppSender } from "../../lib/whatsapp/tenant-invitation";
import { isDeliverableTenantEmail } from "./tenant-password-reset";
import { createAuditLogRepositoryFromEnv, getSharedPoolFromEnv, normalizeTenantPhoneNumber } from "@hhousing/data-access";
import type { Tenant } from "@hhousing/domain";

const authUserSchema = z.object({ id: z.string().min(1), email: z.string().nullish() });
const authPageSchema = z.object({ users: z.array(authUserSchema) });
const authErrorSchema = z.object({ error_code: z.string() });

function buildSyntheticTenantEmail(phoneNormalized: string): string {
  return `${phoneNormalized}@phone.tenant.harakaproperty.local`;
}

export function resolveInvitationContactEmail(tenant: Tenant): string | null {
  if (isDeliverableTenantEmail(tenant.email)) {
    return tenant.email.trim();
  }
  const phoneNormalized = tenant.phone ? normalizeTenantPhoneNumber(tenant.phone) : null;
  if (phoneNormalized) {
    return buildSyntheticTenantEmail(phoneNormalized);
  }
  return null;
}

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

function mapPreview(preview: Awaited<ReturnType<TenantLeaseRepository["getTenantInvitationPreviewByTokenHash"]>>): TenantInvitationPreview | null {
  if (preview === null) {
    return null;
  }

  return {
    invitationId: preview.invitationId,
    tenantId: preview.tenantId,
    organizationId: preview.organizationId,
    organizationName: preview.organizationName,
    tenantFullName: preview.tenantFullName,
    tenantEmail: preview.tenantEmail,
    tenantPhone: preview.tenantPhone,
    leaseId: preview.leaseId,
    unitId: preview.unitId,
    leaseStartDate: preview.leaseStartDate,
    leaseEndDate: preview.leaseEndDate,
    monthlyRentAmount: preview.monthlyRentAmount,
    currencyCode: preview.currencyCode,
    expiresAtIso: preview.expiresAtIso
  };
}

async function findSupabaseUserByEmail(
  supabaseAdminUrl: string,
  supabaseServiceRoleKey: string,
  email: string
): Promise<string | null> {
  const normalizedEmail = email.trim().toLowerCase();
  const pageSize = 50;
  // Never forward the service key to a URL supplied by a pagination header.
  const seenPages = new Set<string>();
  const signal = AbortSignal.timeout(15_000);
  for (let page = 1; ; page++) {
    const url = new URL("/auth/v1/admin/users", supabaseAdminUrl);
    url.searchParams.set("page", String(page));
    url.searchParams.set("per_page", String(pageSize));
    const response = await fetch(url.href, {
      method: "GET",
      cache: "no-store",
      signal,
      redirect: "error",
      headers: {
        apikey: supabaseServiceRoleKey,
        Authorization: `Bearer ${supabaseServiceRoleKey}`
      }
    });
    if (!response.ok) throw new Error("AUTH_LOOKUP_FAILED");

    const { users } = authPageSchema.parse(await response.json());
    const firstId = users[0]?.id;
    if (firstId && seenPages.has(firstId)) throw new Error("AUTH_LOOKUP_FAILED");
    if (firstId) seenPages.add(firstId);
    const match = users.find(user => user.email?.trim().toLowerCase() === normalizedEmail);
    if (match) return match.id;
    const hasNext = /rel="?next"?/i.test(response.headers.get("link") ?? "");
    if (users.length === 0 && hasNext) throw new Error("AUTH_LOOKUP_FAILED");
    if (users.length < pageSize && !hasNext) return null;
  }
}

async function upsertSupabaseUser(params: {
  supabaseAdminUrl: string;
  supabaseServiceRoleKey: string;
  email: string;
  password: string;
  phone: string | null;
}): Promise<ApiResult<string>> {
  const existingUser = await findSupabaseUserByEmail(
    params.supabaseAdminUrl,
    params.supabaseServiceRoleKey,
    params.email
  );

  if (existingUser) {
    // Do not rotate an existing account password during tenant invitation accept.
    return { success: true, data: existingUser };
  }

  const response = await fetch(`${params.supabaseAdminUrl}/auth/v1/admin/users`, {
    method: "POST",
    redirect: "error",
    headers: {
      "content-type": "application/json",
      apikey: params.supabaseServiceRoleKey,
      Authorization: `Bearer ${params.supabaseServiceRoleKey}`
    },
    body: JSON.stringify({
      email: params.email,
      password: params.password,
      email_confirm: true,
      user_metadata: params.phone ? { phone: params.phone } : undefined
    })
  });

  if (!response.ok) {
    const failure = authErrorSchema.safeParse(await response.json().catch(() => null));
    if (failure.success && failure.data.error_code === "weak_password") {
      return { success: false, code: "VALIDATION_ERROR", error: "Choisissez un mot de passe plus robuste." };
    }
    if (failure.success && failure.data.error_code === "email_exists") {
      // A concurrent signup may have completed after the lookup. Never reset its password.
      const id = await findSupabaseUserByEmail(params.supabaseAdminUrl, params.supabaseServiceRoleKey, params.email);
      if (id) return { success: true, data: id };
    }
    throw new Error("AUTH_CREATION_FAILED");
  }

  return { success: true, data: authUserSchema.parse(await response.json()).id };
}

export interface CreateTenantInvitationRequest {
  confirmedPhone?: string;
  retry?: { invitationId: string; channel: NotificationChannel; attempt: string };
  tenantId: string;
  session: AuthSession | null;
}

export interface CreateTenantInvitationResponse {
  status: number;
  body: ApiResult<CreateTenantInvitationOutput>;
}

export interface CreateTenantInvitationDeps {
  repository: TenantLeaseRepository;
  teamFunctionsRepository: TeamPermissionRepository;
  createId: () => string;
  createToken?: () => string;
  inviteLinkBaseUrl: string;
  organizationRepository?: Pick<OrganizationPropertyUnitRepository, "getOrganizationById">;
  notificationChannels?: NotificationChannel[];
  sendInvitationEmail?: (input: {
    to: string;
    tenantFullName: string;
    activationLink: string;
    organization?: Organization | null;
  }) => Promise<void>;
  sendInvitationWhatsApp?: TenantInvitationWhatsAppSender;
}

// Keep only the existing invitation hash in storage. Reconstruct the opaque bearer
// from a server-only secret and random invitation ID for a specific tenant/contact.
export function reusableToken(tenant: Tenant, email: string, id: string) {
  const secret = process.env.TENANT_INVITATION_RETRY_SECRET;
  if (!secret || secret.length < 32) return null;
  return createHmac("sha256", secret)
    .update(JSON.stringify([tenant.organizationId, tenant.id, email, id])).digest("hex");
}

async function claimInvitationRetry(retry: NonNullable<CreateTenantInvitationRequest["retry"]>,
  tenant: Tenant, email: string, repository: TenantLeaseRepository, base: string, session: AuthSession) {
  const token = reusableToken(tenant, email, retry.invitationId);
  if (!token) return null;
  const preview = await repository.getTenantInvitationPreviewByTokenHash(hashToken(token));
  if (!preview || preview.tenantId !== tenant.id || preview.organizationId !== tenant.organizationId ||
      preview.invitationId !== retry.invitationId || preview.tenantEmail !== email) return null;
  const { rows } = await getSharedPoolFromEnv(process.env).query(
    `select id from audit_logs where organization_id=$1 and entity_type='tenant_invitation' and entity_id=$2
       and metadata->'notifications' @> $3::jsonb limit 1`,
    [tenant.organizationId, retry.invitationId, JSON.stringify([{ channel: retry.channel, status: "failed", attempt: retry.attempt }])]);
  if (!rows.length) return null;
  try {
    await createAuditLogRepositoryFromEnv(process.env).createAuditLog({
      id: "invite_retry_" + retry.attempt, organizationId: tenant.organizationId,
      actorMemberId: session.memberships.find(m => m.organizationId === tenant.organizationId)?.id ?? null,
      actionKey: "operations.tenant_invitation.retry",
      entityType: "tenant_invitation", entityId: retry.invitationId, metadata: { channel: retry.channel }
    });
  } catch { return null; }
  return {
    invitation: { id: retry.invitationId, email, tenantId: tenant.id, expiresAtIso: preview.expiresAtIso },
    activationLink: buildActivationLink(base, token)
  };
}

export async function issueTenantLink(repository: TenantLeaseRepository, tenant: Tenant, userId: string,
  invitationEmail: string, base: string, id: string, token: string) {
  const tokenHash = hashToken(token);
  const expiresAtIso = buildExpiryIso(7);

  await repository.revokeActiveTenantInvitations(tenant.id, tenant.organizationId);
  const invitation = await repository.createTenantInvitation({
    id,
    tenantId: tenant.id,
    organizationId: tenant.organizationId,
    email: invitationEmail,
    tokenHash,
    expiresAtIso,
    createdByUserId: userId
  });

  const activationLink = buildActivationLink(base, token);
  return { invitation, activationLink };
}

function invitationExpiryIso(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

// Reuse a still-valid HMAC invitation so a manual resend does not revoke the
// activation link already delivered during lease activation or a previous send.
async function reuseActiveTenantLink(tenant: Tenant, invitationEmail: string, base: string) {
  const { rows } = await getSharedPoolFromEnv(process.env).query<{
    id: string;
    email: string;
    token_hash: string;
    expires_at: string | Date;
  }>(
    `select id, email, token_hash, expires_at
       from tenant_invitations
      where organization_id = $1
        and tenant_id = $2
        and used_at is null
        and revoked_at is null
        and expires_at > now()
      limit 1`,
    [tenant.organizationId, tenant.id]
  );
  const row = rows[0];
  if (!row || row.email !== invitationEmail) {
    return null;
  }
  const token = reusableToken(tenant, row.email, row.id);
  if (!token || hashToken(token) !== row.token_hash) {
    return null;
  }
  return {
    invitation: {
      id: row.id,
      email: row.email,
      tenantId: tenant.id,
      expiresAtIso: invitationExpiryIso(row.expires_at)
    },
    activationLink: buildActivationLink(base, token)
  };
}

export async function createTenantInvitation(
  request: CreateTenantInvitationRequest,
  deps: CreateTenantInvitationDeps
): Promise<CreateTenantInvitationResponse> {
  const sessionResult = requireOperatorSession(request.session);
  if (!sessionResult.success) {
    return { status: mapErrorCodeToHttpStatus(sessionResult.code), body: sessionResult };
  }

  const permissionResult = await requirePermission(
    sessionResult.data,
    Permission.MANAGE_TENANTS,
    deps.teamFunctionsRepository,
    true
  );
  if (!permissionResult.success) {
    return { status: mapErrorCodeToHttpStatus(permissionResult.code), body: permissionResult };
  }

  const tenant = await deps.repository.getTenantById(
    request.tenantId,
    sessionResult.data.organizationId
  );

  if (tenant === null) {
    return {
      status: 404,
      body: { success: false, code: "NOT_FOUND", error: "Tenant not found" }
    };
  }

  if (tenant.authUserId) {
    return {
      status: 409,
      body: { success: false, code: "FORBIDDEN", error: "Ce locataire a déjà accès à l'application" }
    };
  }

  const invitationEmail = resolveInvitationContactEmail(tenant);
  const whatsappRecipient = await communicationPhone(sessionResult.data, tenant, request.confirmedPhone);
  const deliverableEmail = isDeliverableTenantEmail(tenant.email) ? tenant.email.trim() : null;

  if (!invitationEmail || (!deliverableEmail && !whatsappRecipient)) {
    return {
      status: 400,
      body: {
        success: false,
        code: "VALIDATION_ERROR",
        error: "Ajoutez un e-mail ou vérifiez le numéro et le consentement WhatsApp."
      }
    };
  }

  const enabled = deps.notificationChannels ?? getDefaultNotificationChannels();
  const canEmail = enabled.includes("email") && deps.sendInvitationEmail && deliverableEmail;
  const canWhatsApp = enabled.includes("whatsapp") && deps.sendInvitationWhatsApp && whatsappRecipient;
  if (!request.retry && !canEmail && !canWhatsApp) {
    return { status: 400, body: { success: false, code: "VALIDATION_ERROR",
      error: "Invitation non envoyée. Aucun canal autorisé et configuré pour ce locataire." } };
  }
  const organization = deps.organizationRepository
    ? await deps.organizationRepository.getOrganizationById(sessionResult.data.organizationId)
    : null;
  const base = await tenantInviteUrl(organization, deps.inviteLinkBaseUrl);
  const retry = request.retry;
  const reused = retry ? null : await reuseActiveTenantLink(tenant, invitationEmail, base);
  const id = retry?.invitationId ?? reused?.invitation.id ?? deps.createId();
  const token = deps.createToken?.() ?? reusableToken(tenant, invitationEmail, id);
  const issued = retry
    ? await claimInvitationRetry(retry, tenant, invitationEmail, deps.repository, base, sessionResult.data)
    : reused ?? await issueTenantLink(deps.repository, tenant, sessionResult.data.userId, invitationEmail, base, id,
        token ?? randomBytes(24).toString("hex"));
  if (!issued) {
    return { status: 409, body: { success: false, code: "VALIDATION_ERROR", error: "Renvoi déjà traité ou invitation expirée." } };
  }
  const { invitation, activationLink } = issued;
  const organizationName = organization?.name ?? "Haraka Property";

  const dispatchResult = await dispatchDualChannelNotification({
    channels: retry ? [retry.channel] : ["email", "whatsapp"],
    sendEmail:
      enabled.includes("email") && deps.sendInvitationEmail && deliverableEmail
        ? () =>
            deps.sendInvitationEmail!({
              to: deliverableEmail,
              tenantFullName: tenant.fullName,
              activationLink,
              organization
            })
        : undefined,
    sendWhatsApp:
      enabled.includes("whatsapp") && deps.sendInvitationWhatsApp && whatsappRecipient
        ? () =>
            deps.sendInvitationWhatsApp!({
              organizationId: tenant.organizationId,
              tenantId: tenant.id,
              to: whatsappRecipient,
              tenantFullName: tenant.fullName,
              organizationName,
              activationLink,
              createMessageId: deps.createId
            })
        : undefined
  });

  const notifications: NotificationChannelDeliveryStatus[] = dispatchResult.results.map(({ channel, status }) => ({
    channel, status, ...(status === "failed" && token ? { attempt: randomUUID() } : {})
  }));

  await logOperatorAuditEvent({
    organizationId: sessionResult.data.organizationId,
    actorMemberId: sessionResult.data.memberships.find((membership) => membership.organizationId === sessionResult.data.organizationId)?.id ?? null,
    actionKey: notifications.some(n => n.status === "sent") ? "operations.tenant_invitation.sent" : "operations.tenant_invitation.unsent",
    entityType: "tenant_invitation",
    entityId: invitation.id,
    metadata: {
      tenantId: invitation.tenantId,
      email: invitation.email,
      phone: tenant.phone,
      whatsappRecipient,
      expiresAtIso: invitation.expiresAtIso,
      notifications
    }
  });

  return {
    status: 201,
    body: {
      success: true,
      data: {
        invitationId: invitation.id,
        tenantId: invitation.tenantId,
        email: invitation.email,
        expiresAtIso: invitation.expiresAtIso,
        activationLink,
        notifications
      }
    }
  };
}

export interface ValidateTenantInvitationRequest {
  token: string | null;
}

export interface ValidateTenantInvitationResponse {
  status: number;
  body: ApiResult<ValidateTenantInvitationOutput>;
}

export interface ValidateTenantInvitationDeps {
  repository: TenantLeaseRepository;
  assertOrganizationAvailable: (organizationId: string) => Promise<boolean>;
}

export async function validateTenantInvitation(
  request: ValidateTenantInvitationRequest,
  deps: ValidateTenantInvitationDeps
): Promise<ValidateTenantInvitationResponse> {
  const token = request.token?.trim();
  if (!token) {
    return {
      status: 400,
      body: { success: false, code: "VALIDATION_ERROR", error: "token is required" }
    };
  }

  const preview = await deps.repository.getTenantInvitationPreviewByTokenHash(hashToken(token));
  if (preview === null || !(await deps.assertOrganizationAvailable(preview.organizationId))) {
    return {
      status: 404,
      body: { success: false, code: "NOT_FOUND", error: "Invitation not found or expired" }
    };
  }

  return {
    status: 200,
    body: {
      success: true,
      data: {
        invitation: mapPreview(preview) as TenantInvitationPreview
      }
    }
  };
}

export interface AcceptTenantInvitationRequest {
  body: unknown;
}

export interface AcceptTenantInvitationResponse {
  status: number;
  body: ApiResult<AcceptTenantInvitationOutput>;
}

export interface AcceptTenantInvitationDeps {
  repository: TenantLeaseRepository;
  authRepository: AuthRepository;
  createMembershipId: () => string;
  supabaseAdminUrl: string;
  supabaseServiceRoleKey: string;
  assertOrganizationAvailable: (organizationId: string) => Promise<boolean>;
}

export async function acceptTenantInvitation(
  request: AcceptTenantInvitationRequest,
  deps: AcceptTenantInvitationDeps
): Promise<AcceptTenantInvitationResponse> {
  const parsed = parseAcceptTenantInvitationInput(request.body);
  if (!parsed.success) {
    return { status: mapErrorCodeToHttpStatus(parsed.code), body: parsed };
  }

  const preview = await deps.repository.getTenantInvitationPreviewByTokenHash(
    hashToken(parsed.data.token)
  );
  if (preview === null) {
    return {
      status: 404,
      body: { success: false, code: "NOT_FOUND", error: "Invitation not found or expired" }
    };
  }

  if (!(await deps.assertOrganizationAvailable(preview.organizationId))) {
    return {
      status: 404,
      body: { success: false, code: "NOT_FOUND", error: "Invitation not found or expired" }
    };
  }

  const account = await upsertSupabaseUser({
    supabaseAdminUrl: deps.supabaseAdminUrl,
    supabaseServiceRoleKey: deps.supabaseServiceRoleKey,
    email: preview.tenantEmail,
    password: parsed.data.password,
    phone: parsed.data.phone ?? preview.tenantPhone
  });

  if (!account.success) return { status: 400, body: account };
  const userId = account.data;

  const existingMembership = await deps.authRepository.getMembershipByUserAndOrg(
    userId,
    preview.organizationId
  );

  if (existingMembership && existingMembership.role !== "tenant") {
    return {
      status: 409,
      body: {
        success: false,
        code: "FORBIDDEN",
        error: "User already belongs to this organization with a non-tenant role"
      }
    };
  }

  const membership =
    existingMembership ??
    (await deps.authRepository.createOrganizationMembership({
      id: deps.createMembershipId(),
      organizationId: preview.organizationId,
      userId,
      role: "tenant",
      status: "active",
      canOwnProperties: false
    }));

  const tenant = await deps.repository.linkTenantAuthUser(
    preview.tenantId,
    preview.organizationId,
    userId,
    parsed.data.phone ?? null
  );

  if (tenant === null) {
    return {
      status: 409,
      body: { success: false, code: "FORBIDDEN", error: "Tenant account already activated" }
    };
  }

  await deps.repository.markTenantInvitationUsed(preview.invitationId);

  return {
    status: 200,
    body: {
      success: true,
      data: {
        tenantId: preview.tenantId,
        userId,
        organizationId: preview.organizationId,
        membershipId: membership.id
      }
    }
  };
}