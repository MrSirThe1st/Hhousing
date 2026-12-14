import { appendExchangeRate, listExchangeRates } from "../../../api/finance/exchange-rates";
import { extractAuthSessionFromCookies } from "../../../auth/session-adapter";
import {
  createExchangeRateRepo,
  createTeamFunctionsRepo,
  jsonResponse,
  parseJsonBody
} from "../shared";

export async function GET(request: Request): Promise<Response> {
  const session = await extractAuthSessionFromCookies();
  const url = new URL(request.url);
  const query: Record<string, string> = {};
  url.searchParams.forEach((value, key) => {
    query[key] = value;
  });

  const result = await listExchangeRates(
    { query, session },
    {
      repository: createExchangeRateRepo(),
      teamFunctionsRepository: createTeamFunctionsRepo()
    }
  );

  return jsonResponse(result.status, result.body);
}

export async function POST(request: Request): Promise<Response> {
  const session = await extractAuthSessionFromCookies();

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

  const result = await appendExchangeRate(
    { body, session },
    {
      repository: createExchangeRateRepo(),
      teamFunctionsRepository: createTeamFunctionsRepo()
    }
  );

  return jsonResponse(result.status, result.body);
}
