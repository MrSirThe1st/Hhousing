import { jsonResponse } from "../../../shared";
import { createPaymentRepositoryFromEnv } from "@hhousing/data-access";

interface UpdateOverdueOrganizationResult {
  organizationId: string;
  updated: number;
}

interface UpdateOverdueFailureResult {
  organizationId: string;
  error: string;
}

interface UpdateOverdueResponse {
  processedOrganizations: number;
  totalUpdated: number;
  organizations: UpdateOverdueOrganizationResult[];
  failures: UpdateOverdueFailureResult[];
}

function getBearerToken(headers: Headers): string | null {
  const authorization = headers.get("authorization");
  if (!authorization) {
    return null;
  }

  const match = authorization.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  return token ? token : null;
}

function formatFailure(error: unknown): string {
  if (process.env.NODE_ENV === "production") {
    return "Update overdue failed";
  }

  return error instanceof Error ? error.message : "Unknown error";
}

/**
 * NHO-35: primary overdue flip cron (page-load flip remains as backup).
 * Auth mirrors generate-recurring (CRON_SECRET Bearer).
 */
async function handleUpdateOverdue(request: Request): Promise<Response> {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    return jsonResponse(500, {
      success: false,
      error: "CRON_SECRET is not configured"
    });
  }

  const providedSecret = getBearerToken(request.headers);
  if (providedSecret !== cronSecret) {
    return jsonResponse(401, {
      success: false,
      error: "Unauthorized"
    });
  }

  const paymentRepository = createPaymentRepositoryFromEnv(process.env);
  const organizationIds = await paymentRepository.listOrganizationsWithPendingPayments();

  const organizations: UpdateOverdueOrganizationResult[] = [];
  const failures: UpdateOverdueFailureResult[] = [];
  let totalUpdated = 0;

  for (const organizationId of organizationIds) {
    try {
      const updated = await paymentRepository.updateOverduePayments(organizationId);
      organizations.push({ organizationId, updated });
      totalUpdated += updated;
    } catch (error) {
      failures.push({ organizationId, error: formatFailure(error) });
    }
  }

  const response: UpdateOverdueResponse = {
    processedOrganizations: organizations.length,
    totalUpdated,
    organizations,
    failures
  };

  return jsonResponse(200, {
    success: true,
    data: response
  });
}

export async function GET(request: Request): Promise<Response> {
  return handleUpdateOverdue(request);
}

export async function POST(request: Request): Promise<Response> {
  return handleUpdateOverdue(request);
}
