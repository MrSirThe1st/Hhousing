import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { AuthSession } from "@hhousing/api-contracts";
import { Permission } from "@hhousing/api-contracts";
import type { Lease, Organization, Tenant } from "@hhousing/domain";
import { getSharedPoolFromEnv } from "@hhousing/data-access";
import { createDocumentRepo, createFinanceLedgerRepo, createRepositoryFromEnv, createTeamFunctionsRepo, createTenantLeaseRepo } from "../../app/api/shared";
import { requirePermission } from "../../api/organizations/permissions";
import { issueTenantLink, resolveInvitationContactEmail, reusableToken } from "../../api/tenants/tenant-invitations";
import { isDeliverableTenantEmail } from "../../api/tenants/tenant-password-reset";
import { sendManagedEmailFromEnv } from "../email/resend";
import { tenantDownloads, unpublished } from "../tenant-app-links";
import { communicationPhone } from "../whatsapp/tenant-consent";
import { createTenantInvitationWhatsAppSenderFromEnv } from "../whatsapp/tenant-invitation";
import { buildLeasePropertyLabel } from "../whatsapp/lease-documents";
import { extractStorageObjectPath } from "../storage/documents-storage-paths";
import { createSignedStorageUrl } from "../storage/documents-storage";
import { getDefaultNotificationChannels, type NotificationChannel } from "./channels";
import { defaultInviteUrl, tenantInviteUrl } from "./tenant-links";
import { deliverOnce, leaseHistory, recordEvent, type Notice } from "./lease-history";
import { sendDocumentCommunication } from "./document-communication";

const channels: NotificationChannel[] = ["email", "whatsapp"];
const signedKey = "operations.lease.signed_copy";
const escape = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const date = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

export function moveInBody(lease: Lease, org: Organization, tenant: Tenant, label: string, address: string,
  balance: number | null, link?: string) {
  const money = (value: number) => value.toLocaleString("fr-FR", { maximumFractionDigits: 2 }) + " " + lease.currencyCode;
  const contact = [org.contactEmail, org.contactPhone, org.contactWhatsapp, org.address].filter(Boolean).join(" · ");
  const deposit = !lease.depositAmount ? "aucune garantie prévue" : balance === null ? "statut indisponible" : balance <= 0
    ? "aucun versement enregistré" : balance >= lease.depositAmount ? "réglée" : "partiellement réglée";
  const frequency = { monthly: "mensuel", quarterly: "trimestriel", annually: "annuel" }[lease.paymentFrequency];
  const downloads = tenantDownloads();
  const urls = [downloads.apple, downloads.google].filter((url): url is string => !!url);
  if (!urls.length && downloads.direct) urls.push(downloads.direct);
  return [
    ...[
      "Bonjour " + tenant.fullName + ",",
      org.name + " confirme l’activation de votre bail.",
      contact && "Votre gestionnaire — " + contact,
      label + " · " + address,
      "Début du bail — " + date(lease.startDate),
      "Loyer mensuel — " + money(lease.monthlyRentAmount) + " · Paiement " + frequency,
      "Début des paiements — " + date(lease.paymentStartDate) + " · Jour d’échéance — " + lease.dueDayOfMonth,
      "Garantie locative — " + money(lease.depositAmount) + " — " + deposit,
      "Pour connaître les modalités de règlement, contactez votre gestionnaire."
    ].filter(Boolean).map(escape),
    link ? '<a href="' + escape(link) + '">Activez votre compte Mon Espace</a> et choisissez votre mot de passe.' :
      "Ouvrez Mon Espace et connectez-vous avec vos identifiants habituels.",
    urls.length ? urls.map(url => '<a href="' + escape(url) + '">Télécharger Mon Espace</a>').join(" · ") : unpublished
  ].join("\n");
}

async function activationLink(session: AuthSession, tenant: Tenant, organization: Organization, retry: boolean) {
  const allowed = await requirePermission(session, Permission.MANAGE_TENANTS, createTeamFunctionsRepo(), true);
  const email = resolveInvitationContactEmail(tenant);
  if (!allowed.success || !email) throw new Error("INVITATION_UNAVAILABLE");
  const base = await tenantInviteUrl(organization, defaultInviteUrl());
  const repository = createTenantLeaseRepo();
  const { rows } = await getSharedPoolFromEnv(process.env).query<{ id: string; token_hash: string }>(
    `select id, token_hash from tenant_invitations where organization_id=$1 and tenant_id=$2
     and email=$3 and used_at is null and revoked_at is null and expires_at>now()`,
    [tenant.organizationId, tenant.id, email]);
  if (rows[0]) {
    const token = reusableToken(tenant, email, rows[0].id);
    if (token && createHash("sha256").update(token).digest("hex") === rows[0].token_hash) {
      const url = new URL(base);
      url.searchParams.set("token", token);
      return url.href;
    }
    if (retry) throw new Error("ACTIVE_INVITATION_CANNOT_BE_REUSED");
  }
  const id = "tin_" + randomUUID();
  return (await issueTenantLink(repository, tenant, session.userId, email, base, id, reusableToken(tenant, email, id) ?? randomBytes(24).toString("hex"))).activationLink;
}

export type Retry = { channel: NotificationChannel; attempt: string; documentId?: string };

export async function communicateLease(session: AuthSession, leaseId: string, options: {
  retry?: Retry; signedDocumentId?: string; confirmedPhone?: string
} = {}): Promise<Notice[]> {
  const { organizationId } = session;
  if (!organizationId) return [];
  const { retry, signedDocumentId } = options;
  const results: Notice[] = [];
  let active = false;
  try {
    const repository = createTenantLeaseRepo();
    const lease = await repository.getLeaseById(leaseId, organizationId);
    if (!lease) return [];
    if (signedDocumentId) {
      await recordEvent(session, leaseId, signedKey, { documentId: signedDocumentId });
    }
    if (lease.status !== "active") return [];
    active = true;
    if (retry) {
      const history = await leaseHistory(organizationId, leaseId);
      if (!history.some(n => n.channel === retry.channel && n.documentId === retry.documentId &&
        n.status === "failed" && n.attempt === retry.attempt)) return history;
    }
    const tenant = await repository.getTenantById(lease.tenantId, organizationId);
    const portfolio = createRepositoryFromEnv();
    if (!tenant || tenant.organizationId !== organizationId || !portfolio.success) throw new Error("UNAVAILABLE");
    const org = await portfolio.data.getOrganizationById(organizationId);
    const unit = await portfolio.data.getUnitById(lease.unitId, organizationId);
    const property = unit && await portfolio.data.getPropertyById(unit.propertyId, organizationId);
    if (!org || !unit || !property) throw new Error("UNAVAILABLE");
    const label = buildLeasePropertyLabel({ propertyName: property.name, unitNumber: unit.unitNumber });
    const email = isDeliverableTenantEmail(tenant.email) ? tenant.email.trim() : null;
    const phone = await communicationPhone(session, tenant, options.confirmedPhone);
    const enabled = getDefaultNotificationChannels();
    let link: Promise<string> | undefined;
    const send = async (channel: NotificationChannel, documentId?: string): Promise<Notice["status"]> => {
      if (!enabled.includes(channel) || (channel === "email" ?
        !email || !process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL : !phone)) return "skipped";
      if (documentId) {
        const doc = await createDocumentRepo().getDocumentById(documentId, organizationId);
        if (!doc || doc.attachmentType !== "lease" || doc.attachmentId !== leaseId ||
          doc.documentType !== "lease_agreement" || !doc.fileUrl.startsWith(organizationId + "/lease/" + leaseId + "/") ||
          extractStorageObjectPath(doc.fileUrl) !== doc.fileUrl || /\.\.|[\\%?#]/.test(doc.fileUrl)) return "skipped";
        const notices = await sendDocumentCommunication({
          channels: [channel], organizationId, tenantId: tenant.id, tenantEmail: email ?? "",
          tenantPhone: phone, tenantWhatsappNumber: tenant.whatsappNumber,
          tenantWhatsappOptIn: tenant.whatsappOptIn, tenantFullName: tenant.fullName,
          organizationName: org.name, propertyLabel: label, organization: org,
          documentsLink: channel === "whatsapp" ? await createSignedStorageUrl({ objectPath: doc.fileUrl, expiresInSeconds: 86400 }) : "",
          emailSubject: "Votre bail signé est disponible",
          emailBody: escape("Bonjour " + tenant.fullName + ", votre bail signé pour " + label + " est joint à ce message."),
          attachments: [doc], createMessageId: randomUUID
        });
        return notices[0]?.status ?? "skipped";
      }
      const whatsapp = channel === "whatsapp" ? createTenantInvitationWhatsAppSenderFromEnv({ activation: !tenant.authUserId }) : null;
      if (channel === "whatsapp" && !whatsapp) return "skipped";
      const activation = tenant.authUserId ? undefined : await (link ??= activationLink(session, tenant, org, !!retry));
      if (whatsapp && phone) {
        await whatsapp({ organizationId, tenantId: tenant.id, to: phone, tenantFullName: tenant.fullName,
          organizationName: org.name, propertyLabel: label, activationLink: activation ?? "" });
      } else if (email) {
        const deposit = await createFinanceLedgerRepo().sumDepositLiabilityBalance(organizationId, leaseId, lease.currencyCode);
        await sendManagedEmailFromEnv({ to: email, organization: org, subject: "Confirmation de votre bail — " + org.name,
          body: moveInBody(lease, org, tenant, label, [property.address, property.city].filter(Boolean).join(", "),
            deposit?.liabilityBalance ?? null, activation) });
      }
      return "sent";
    };
    const dispatch = async (documentId?: string) => {
      for (const channel of retry ? [retry.channel] : channels) {
        results.push(await deliverOnce(session, leaseId, channel, documentId, retry?.attempt, () => send(channel, documentId)));
      }
    };
    if (retry) await dispatch(retry.documentId);
    else if (signedDocumentId) await dispatch(signedDocumentId);
    else {
      await dispatch();
      const { rows } = await getSharedPoolFromEnv(process.env).query<{ id: string }>(
        `select distinct metadata->>'documentId' as id from audit_logs
         where organization_id=$1 and entity_type='lease' and entity_id=$2 and action_key=$3`,
        [organizationId, leaseId, signedKey]);
      for (const row of rows) if (row.id) await dispatch(row.id);
    }
  } catch {
    // A committed lease remains valid even if the communication infrastructure is offline.
    console.warn("Lease communication unavailable", { organizationId, leaseId });
    if (active && !results.length && !retry) {
      for (const channel of channels) {
        results.push(await deliverOnce(session, leaseId, channel, signedDocumentId, undefined, async () => "failed"));
      }
    }
  }
  return results;
}
