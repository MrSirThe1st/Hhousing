import { createOfficialOrganizationRepositoryFromEnv, createPlatformAdminRepositoryFromEnv } from "@hhousing/data-access";
import { mapErrorCodeToHttpStatus, requirePlatformAdminSession } from "../../../../../../api/shared";
import { extractAuthSessionFromCookies } from "../../../../../../auth/session-adapter";
import { jsonResponse, parseJsonBody } from "../../../../shared";
import { randomUUID } from "crypto";
import { z } from "zod";

const schema = z.object({
  verificationStatus: z.enum(["verified", "unverified"])
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  const access = requirePlatformAdminSession(await extractAuthSessionFromCookies());
  if (!access.success) {
    return jsonResponse(mapErrorCodeToHttpStatus(access.code), access);
  }

  const { id: organizationId } = await context.params;
  let body: unknown;
  try {
    body = await parseJsonBody(request);
  } catch {
    return jsonResponse(400, {
      success: false,
      code: "VALIDATION_ERROR",
      error: "Invalid JSON body"
    });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse(400, {
      success: false,
      code: "VALIDATION_ERROR",
      error: parsed.error.issues[0]?.message ?? "verificationStatus must be verified or unverified"
    });
  }

  try {
    const officialRepo = createOfficialOrganizationRepositoryFromEnv(process.env);
    const organization = await officialRepo.setOrganizationVerificationStatus(
      organizationId,
      parsed.data.verificationStatus
    );
    if (!organization) {
      return jsonResponse(404, {
        success: false,
        code: "NOT_FOUND",
        error: "Organization not found"
      });
    }

    const platformRepo = createPlatformAdminRepositoryFromEnv(process.env);
    await platformRepo.createPlatformAuditLog({
      id: randomUUID(),
      actorUserId: access.data.userId,
      actionKey:
        parsed.data.verificationStatus === "verified"
          ? "organization.verify"
          : "organization.unverify",
      entityType: "organization",
      entityId: organizationId,
      metadata: { verificationStatus: parsed.data.verificationStatus }
    });

    return jsonResponse(200, { success: true, data: organization });
  } catch (error) {
    console.error("Failed to update organization verification", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to update organization verification"
    });
  }
}
