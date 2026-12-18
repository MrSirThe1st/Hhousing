import { Permission } from "@hhousing/api-contracts";
import { runFinanceTransactionFromEnv } from "@hhousing/data-access";
import { rejectIfModuleNotEntitled } from "../../../../api/entitlements/require-module-entitlement";
import { buildPortabilityZip, ExportLimitError, MaintenancePhotoPathError } from "../../../../api/exports/portability-package";
import { loadPortabilityExport } from "../../../../api/exports/load-portability-export";
import { requirePermission } from "../../../../api/organizations/permissions";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../../../../api/shared";
import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import { getScopedPortfolioData } from "../../../../lib/operator-scope-portfolio";
import { downloadStorageObject } from "../../../../lib/storage/documents-storage";
import { createTeamFunctionsRepo, jsonResponse } from "../../shared";

export async function GET(request: Request): Promise<Response> {
  const access = requireOperatorSession(await extractAuthSessionFromCookies());
  if (!access.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(access.code), access);
  }
  const session = access.data;
  const documentsDenied = await rejectIfModuleNotEntitled(session.organizationId, "documents");
  if (documentsDenied) {
    return jsonResponse(mapErrorCodeToHttpStatus(documentsDenied.code), documentsDenied);
  }
  const billingDenied = await rejectIfModuleNotEntitled(session.organizationId, "billing");
  if (billingDenied) {
    return jsonResponse(mapErrorCodeToHttpStatus(billingDenied.code), billingDenied);
  }
  const teamFunctions = createTeamFunctionsRepo();
  for (const permission of [Permission.VIEW_DOCUMENTS, Permission.VIEW_PAYMENTS]) {
    const permissionResult = await requirePermission(session, permission, teamFunctions, true);
    if (!permissionResult.success) {
      return jsonResponse(403, permissionResult);
    }
  }

  const scoped = await getScopedPortfolioData(session);
  const propertyIds = [...scoped.propertyIds];
  if (propertyIds.length === 0) {
    return jsonResponse(404, { success: false, code: "NOT_FOUND", error: "No properties in scope." });
  }

  try {
    const loaded = await runFinanceTransactionFromEnv(process.env, async (client) => {
      return loadPortabilityExport(client, session.organizationId, propertyIds);
    });
    const downloaded = [];
    for (const file of loaded.files) {
      const object = await downloadStorageObject({ bucket: file.bucket, objectPath: file.objectPath });
      downloaded.push({ id: file.id, path: file.zipPath, bytes: new Uint8Array(object.bytes) });
    }
    const zip = buildPortabilityZip({ manifest: loaded.manifest, files: downloaded });
    return new Response(Buffer.from(zip), {
      status: 200,
      headers: {
        "content-type": "application/zip",
        "content-disposition": `attachment; filename="portability-${session.organizationId}.zip"`
      }
    });
  } catch (error) {
    if (error instanceof MaintenancePhotoPathError) {
      return jsonResponse(422, {
        success: false,
        code: error.code,
        error: "A maintenance photo is outside this organization. The export was stopped."
      });
    }
    if (error instanceof ExportLimitError) {
      return jsonResponse(413, {
        success: false,
        code: "PAYLOAD_TOO_LARGE",
        error: `Export stopped at ${error.entity}. Cap is ${error.cap}; found ${error.found}. Nothing was truncated.`
      });
    }
    console.error("Portability export failed", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: error instanceof Error ? error.message : "Export failed"
    });
  }
}
