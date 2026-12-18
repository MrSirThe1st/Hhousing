import { Permission } from "@hhousing/api-contracts";
import { runFinanceTransactionFromEnv } from "@hhousing/data-access";
import { z } from "zod";
import { rejectIfModuleNotEntitled } from "../../../../api/entitlements/require-module-entitlement";
import { commitMigration, ImportRejected } from "../../../../api/imports/csv-migration";
import { createBoundImportWriter, ImportSchemaNotReady } from "../../../../api/imports/csv-migration-writer";
import { requirePermission } from "../../../../api/organizations/permissions";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../../api/shared";
import { createId, createTeamFunctionsRepo, jsonResponse, parseJsonBody } from "../../shared";
import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";

const importBodySchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(160),
  propertiesCsv: z.string().max(2_000_000).optional(),
  unitsCsv: z.string().max(2_000_000).optional(),
  tenantsCsv: z.string().max(2_000_000).optional(),
  leasesCsv: z.string().max(2_000_000).optional(),
  openingBalancesCsv: z.string().max(2_000_000).optional()
});

export async function POST(request: Request): Promise<Response> {
  const access = requireOperatorSession(await extractAuthSessionFromCookies());
  if (!access.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(access.code), access);
  }
  const session = access.data;

  const portfolioDenied = await rejectIfModuleNotEntitled(session.organizationId, "portfolio");
  if (portfolioDenied) {
    return jsonResponse(mapErrorCodeToHttpStatus(portfolioDenied.code), portfolioDenied);
  }

  let body: unknown;
  try {
    body = await parseJsonBody(request);
  } catch {
    return jsonResponse(400, { success: false, code: "VALIDATION_ERROR", error: "Body must be valid JSON" });
  }
  const parsed = importBodySchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse(400, { success: false, code: "VALIDATION_ERROR", error: parsed.error.issues[0]?.message ?? "Invalid import" });
  }

  const teamFunctions = createTeamFunctionsRepo();
  const required: Permission[] = [];
  if (parsed.data.propertiesCsv || parsed.data.unitsCsv) required.push(Permission.MANAGE_PROPERTIES);
  if (parsed.data.tenantsCsv) required.push(Permission.MANAGE_TENANTS);
  if (parsed.data.leasesCsv) required.push(Permission.CREATE_LEASE);
  if (parsed.data.openingBalancesCsv) required.push(Permission.RECORD_PAYMENT);
  for (const permission of required) {
    const permissionResult = await requirePermission(session, permission, teamFunctions, true);
    if (!permissionResult.success) {
      return jsonResponse(403, permissionResult);
    }
  }
  if (parsed.data.openingBalancesCsv) {
    const billingDenied = await rejectIfModuleNotEntitled(session.organizationId, "billing");
    if (billingDenied) {
      return jsonResponse(mapErrorCodeToHttpStatus(billingDenied.code), billingDenied);
    }
  }

  try {
    const report = await runFinanceTransactionFromEnv(process.env, async (client) => {
      return commitMigration({
        organizationId: session.organizationId,
        userId: session.userId,
        request: parsed.data,
        createId,
        writer: createBoundImportWriter(client, session.organizationId, session.userId)
      });
    });
    return jsonResponse(200, { success: true, data: report });
  } catch (error) {
    if (error instanceof ImportRejected) {
      return jsonResponse(422, {
        success: false,
        code: "VALIDATION_ERROR",
        error: "Import rejected. No rows were committed.",
        details: error.errors
      });
    }
    if (error instanceof ImportSchemaNotReady) {
      return jsonResponse(503, {
        success: false,
        code: "SERVICE_UNAVAILABLE",
        error: "CSV import requires migration 0086, which is prepared and not applied."
      });
    }
    console.error("CSV import failed", error);
    return jsonResponse(500, { success: false, code: "INTERNAL_ERROR", error: "Import failed and was rolled back." });
  }
}
