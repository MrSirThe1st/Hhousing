import { z } from "zod";
import type { ApiResult, AuthSession } from "@hhousing/api-contracts";
import type { PlatformMaintenanceRepository } from "@hhousing/data-access";
import type {
  BrandMaintenanceSettings,
  GlobalMaintenanceSettings,
  PlatformMaintenanceSnapshot
} from "@hhousing/domain";
import { mapErrorCodeToHttpStatus, requirePlatformAdminSession } from "../shared";

export interface AdminMaintenanceDeps {
  maintenanceRepository: PlatformMaintenanceRepository;
  createPlatformAuditLog: (input: {
    id: string;
    actorUserId: string;
    actionKey: string;
    entityType: string;
    entityId: string | null;
    metadata: Record<string, unknown>;
  }) => Promise<unknown>;
  createId: () => string;
}

type HandlerResult<T> = { status: number; body: ApiResult<T> };

const patchSchema = z.discriminatedUnion("scope", [
  z.object({
    scope: z.literal("global"),
    enabled: z.boolean(),
    messageFr: z.string().trim().max(2000).nullable().optional()
  }),
  z.object({
    scope: z.literal("brand"),
    brandId: z.string().trim().min(1),
    enabled: z.boolean(),
    messageFr: z.string().trim().max(2000).nullable().optional()
  })
]);

function mapSchemaError(error: unknown): HandlerResult<never> {
  const message = error instanceof Error ? error.message : String(error);
  if (message === "MAINTENANCE_SCHEMA_UNAVAILABLE") {
    return {
      status: 503,
      body: {
        success: false,
        code: "SERVICE_UNAVAILABLE",
        error:
          "Schéma maintenance indisponible. Appliquez la migration 0082 avant d'activer le mode maintenance."
      }
    };
  }
  if (message === "BRAND_NOT_FOUND") {
    return {
      status: 404,
      body: { success: false, code: "NOT_FOUND", error: "Marque introuvable" }
    };
  }
  throw error;
}

export async function getMaintenanceSnapshotHandler(
  session: AuthSession | null,
  deps: AdminMaintenanceDeps
): Promise<HandlerResult<PlatformMaintenanceSnapshot>> {
  const access = requirePlatformAdminSession(session);
  if (!access.success) {
    return { status: mapErrorCodeToHttpStatus(access.code), body: access };
  }

  try {
    const data = await deps.maintenanceRepository.getSnapshot();
    return { status: 200, body: { success: true, data } };
  } catch (error) {
    return mapSchemaError(error);
  }
}

export async function patchMaintenanceHandler(
  session: AuthSession | null,
  body: unknown,
  deps: AdminMaintenanceDeps
): Promise<
  HandlerResult<{
    global?: GlobalMaintenanceSettings;
    brand?: BrandMaintenanceSettings;
    snapshot: PlatformMaintenanceSnapshot;
  }>
> {
  const access = requirePlatformAdminSession(session);
  if (!access.success) {
    return { status: mapErrorCodeToHttpStatus(access.code), body: access };
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        success: false,
        code: "VALIDATION_ERROR",
        error: parsed.error.issues[0]?.message ?? "Payload invalide"
      }
    };
  }

  try {
    let global: GlobalMaintenanceSettings | undefined;
    let brand: BrandMaintenanceSettings | undefined;

    if (parsed.data.scope === "global") {
      global = await deps.maintenanceRepository.setGlobalMaintenance({
        enabled: parsed.data.enabled,
        messageFr: parsed.data.messageFr ?? null,
        updatedByUserId: access.data.userId
      });
      await deps.createPlatformAuditLog({
        id: deps.createId(),
        actorUserId: access.data.userId,
        actionKey: parsed.data.enabled
          ? "maintenance.global.enable"
          : "maintenance.global.disable",
        entityType: "platform_runtime_settings",
        entityId: "default",
        metadata: { enabled: parsed.data.enabled }
      });
    } else {
      brand = await deps.maintenanceRepository.setBrandMaintenance({
        brandId: parsed.data.brandId,
        enabled: parsed.data.enabled,
        messageFr: parsed.data.messageFr ?? null,
        updatedByUserId: access.data.userId
      });
      await deps.createPlatformAuditLog({
        id: deps.createId(),
        actorUserId: access.data.userId,
        actionKey: parsed.data.enabled
          ? "maintenance.brand.enable"
          : "maintenance.brand.disable",
        entityType: "brand",
        entityId: parsed.data.brandId,
        metadata: { enabled: parsed.data.enabled, slug: brand.slug }
      });
    }

    const snapshot = await deps.maintenanceRepository.getSnapshot();
    return {
      status: 200,
      body: { success: true, data: { global, brand, snapshot } }
    };
  } catch (error) {
    return mapSchemaError(error);
  }
}
