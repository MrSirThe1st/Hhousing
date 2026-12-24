import { createHash } from "node:crypto";
import type { AuthSession } from "@hhousing/api-contracts";
import type { Tenant } from "@hhousing/domain";
import { getSharedPoolFromEnv } from "@hhousing/data-access";
import { logOperatorAuditEvent } from "../../api/audit-log";
import { resolveTenantWhatsAppRecipient } from "./phone";

const actionKey = "operations.tenant.whatsapp_consent_confirmed";

// Migration 0053 defaulted the flag to true. Only fall back to the ordinary
// telephone number with an operator attestation for that tenant and number.
export async function communicationPhone(session: AuthSession, tenant: Tenant, confirmedPhone?: string) {
  if (!session.organizationId || session.organizationId !== tenant.organizationId) return null;
  const number = resolveTenantWhatsAppRecipient(tenant);
  if (!number || tenant.whatsappNumber) return number;
  const phoneHash = createHash("sha256").update(JSON.stringify([tenant.organizationId, tenant.id, number])).digest("hex");
  if (confirmedPhone && confirmedPhone === tenant.phone) {
    await logOperatorAuditEvent({ session, actionKey, entityType: "tenant", entityId: tenant.id, metadata: { phoneHash } });
    return number;
  }
  try {
    const result = await getSharedPoolFromEnv(process.env).query(
      `select 1 from audit_logs where organization_id=$1 and entity_type='tenant' and entity_id=$2
         and action_key=$3 and metadata->>'phoneHash'=$4 limit 1`,
      [tenant.organizationId, tenant.id, actionKey, phoneHash]);
    return result.rows.length ? number : null;
  } catch { return null; }
}
