import { createOfficialOrganizationRepositoryFromEnv, createPlatformAdminRepositoryFromEnv } from "@hhousing/data-access";
import { mapErrorCodeToHttpStatus, requirePlatformAdminSession } from "../../../../api/shared";
import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import { jsonResponse, parseJsonBody } from "../../shared";
import { randomUUID } from "crypto";
import { z } from "zod";

const schema = z.object({
  scope: z.enum(["platform", "reseller"]),
  userId: z.string().min(1),
  resellerId: z.string().min(1).optional()
});

export async function POST(request: Request): Promise<Response> {
  const access = requirePlatformAdminSession(await extractAuthSessionFromCookies());
  if (!access.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(access.code), access);
  }

  let body: unknown;
  try {
    body = await parseJsonBody(request);
  } catch {
    return jsonResponse(400, {
      success: false,
      code: "VALIDATION_ERROR",
      error: "Body must be valid JSON"
    });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse(400, {
      success: false,
      code: "VALIDATION_ERROR",
      error: parsed.error.issues[0]?.message ?? "Invalid principal designation"
    });
  }

  if (parsed.data.scope === "reseller" && !parsed.data.resellerId) {
    return jsonResponse(400, {
      success: false,
      code: "VALIDATION_ERROR",
      error: "resellerId is required"
    });
  }

  try {
    const officialRepo = createOfficialOrganizationRepositoryFromEnv(process.env);
    const organization =
      parsed.data.scope === "platform"
        ? await officialRepo.designatePlatformPrincipal(parsed.data.userId)
        : await officialRepo.designateResellerPrincipal(
            parsed.data.resellerId ?? "",
            parsed.data.userId
          );

    const platformRepo = createPlatformAdminRepositoryFromEnv(process.env);
    await platformRepo.createPlatformAuditLog({
      id: randomUUID(),
      actorUserId: access.data.userId,
      actionKey: "principal.designate",
      entityType: "organization",
      entityId: organization.id,
      metadata: {
        scope: parsed.data.scope,
        userId: parsed.data.userId,
        resellerId: parsed.data.resellerId ?? null
      }
    });

    return jsonResponse(200, { success: true, data: { organization } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    console.error("Failed to designate principal", error);
    if (
      message === "PLATFORM_PRINCIPAL_MUST_BE_ACTIVE_ADMIN"
      || message === "RESELLER_PRINCIPAL_MUST_BE_ACTIVE_ADMIN"
    ) {
      return jsonResponse(400, {
        success: false,
        code: "VALIDATION_ERROR",
        error: "The designated principal must be an active administrator"
      });
    }
    if (message === "RESELLER_NOT_FOUND" || message === "RESELLER_OPERATING_ORG_MISSING") {
      return jsonResponse(404, {
        success: false,
        code: "NOT_FOUND",
        error: "Reseller operating organization not found"
      });
    }
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to designate principal"
    });
  }
}
