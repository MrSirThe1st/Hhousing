import { jsonResponse } from "../../../shared";
import { createPlatformAdminRepositoryFromEnv } from "@hhousing/data-access";
import { lazyApplyDueMoveOutsForOrganization } from "../../../../../api/leases/move-out";
import { createFinanceLedgerRepo, createId, createTenantLeaseRepo } from "../../../shared";

function getBearerToken(headers: Headers): string | null {
  const authorization = headers.get("authorization");
  if (!authorization) {
    return null;
  }
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  return token ? token : null;
}

async function handleApplyDueMoveOuts(request: Request): Promise<Response> {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    return jsonResponse(500, {
      success: false,
      error: "CRON_SECRET is not configured"
    });
  }

  if (getBearerToken(request.headers) !== cronSecret) {
    return jsonResponse(401, {
      success: false,
      error: "Unauthorized"
    });
  }

  const platformRepo = createPlatformAdminRepositoryFromEnv(process.env);
  const organizations = await platformRepo.listOrganizations();
  const repository = createTenantLeaseRepo();
  const ledgerDeps = {
    ledger: createFinanceLedgerRepo(),
    createLedgerPublicId: () => createId("fle"),
    createdByUserId: null
  };

  const failures: Array<{ organizationId: string; error: string }> = [];
  for (const organization of organizations) {
    try {
      await lazyApplyDueMoveOutsForOrganization(organization.id, repository, ledgerDeps);
    } catch (error) {
      failures.push({
        organizationId: organization.id,
        error: error instanceof Error ? error.message : "Unknown error"
      });
    }
  }

  return jsonResponse(200, {
    success: true,
    data: {
      processedOrganizations: organizations.length,
      failures
    }
  });
}

export async function GET(request: Request): Promise<Response> {
  return handleApplyDueMoveOuts(request);
}

export async function POST(request: Request): Promise<Response> {
  return handleApplyDueMoveOuts(request);
}
