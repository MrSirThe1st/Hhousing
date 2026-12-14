import type {
  ApiResult,
  AppendExchangeRateOutput,
  AuthSession,
  ListApplicableExchangeRatesOutput,
  ListExchangeRatesOutput
} from "@hhousing/api-contracts";
import {
  Permission,
  parseAppendExchangeRateInput,
  parseListApplicableExchangeRatesInput,
  parseListExchangeRatesFilter
} from "@hhousing/api-contracts";
import type { ExchangeRateRepository } from "@hhousing/data-access";
import { selectDefaultRate } from "@hhousing/domain";
import { mapErrorCodeToHttpStatus, requireOperatorSession } from "../shared";
import type { TeamPermissionRepository } from "../organizations/permissions";
import { requirePermission } from "../organizations/permissions";
import { logOperatorAuditEvent } from "../audit-log";

export interface ListExchangeRatesRequest {
  query: Record<string, string | string[] | undefined>;
  session: AuthSession | null;
}

export interface ListExchangeRatesResponse {
  status: number;
  body: ApiResult<ListExchangeRatesOutput | ListApplicableExchangeRatesOutput>;
}

export interface AppendExchangeRateRequest {
  body: unknown;
  session: AuthSession | null;
}

export interface AppendExchangeRateResponse {
  status: number;
  body: ApiResult<AppendExchangeRateOutput>;
}

export interface ExchangeRateDeps {
  repository: ExchangeRateRepository;
  teamFunctionsRepository: TeamPermissionRepository;
}

export async function listExchangeRates(
  request: ListExchangeRatesRequest,
  deps: ExchangeRateDeps
): Promise<ListExchangeRatesResponse> {
  const sessionResult = requireOperatorSession(request.session);
  if (!sessionResult.success) {
    return { status: mapErrorCodeToHttpStatus(sessionResult.code), body: sessionResult };
  }

  const permissionResult = await requirePermission(
    sessionResult.data,
    Permission.RECORD_PAYMENT,
    deps.teamFunctionsRepository,
    true
  );
  if (!permissionResult.success) {
    return { status: 403, body: permissionResult };
  }

  const organizationId = sessionResult.data.organizationId ?? "";
  const applicable = parseListApplicableExchangeRatesInput(request.query, organizationId);
  if (applicable.success) {
    const rates = await deps.repository.listApplicable(applicable.data);
    const defaultRate = selectDefaultRate(
      rates,
      applicable.data.fromCurrency,
      applicable.data.toCurrency,
      applicable.data.asOfDate
    );
    return {
      status: 200,
      body: {
        success: true,
        data: {
          rates,
          defaultRateId: defaultRate?.id ?? null
        }
      }
    };
  }

  const listed = parseListExchangeRatesFilter(request.query, organizationId);
  if (!listed.success) {
    return { status: mapErrorCodeToHttpStatus(listed.code), body: listed };
  }

  const rates = await deps.repository.listByOrganization(listed.data.organizationId);
  return { status: 200, body: { success: true, data: { rates } } };
}

export async function appendExchangeRate(
  request: AppendExchangeRateRequest,
  deps: ExchangeRateDeps
): Promise<AppendExchangeRateResponse> {
  const sessionResult = requireOperatorSession(request.session);
  if (!sessionResult.success) {
    return { status: mapErrorCodeToHttpStatus(sessionResult.code), body: sessionResult };
  }

  const permissionResult = await requirePermission(
    sessionResult.data,
    Permission.RECORD_PAYMENT,
    deps.teamFunctionsRepository,
    true
  );
  if (!permissionResult.success) {
    return { status: 403, body: permissionResult };
  }

  const parsed = parseAppendExchangeRateInput(
    request.body,
    sessionResult.data.organizationId ?? ""
  );
  if (!parsed.success) {
    return { status: mapErrorCodeToHttpStatus(parsed.code), body: parsed };
  }

  try {
    const rate = await deps.repository.append({
      ...parsed.data,
      createdByUserId: sessionResult.data.userId
    });

    await logOperatorAuditEvent({
      session: sessionResult.data,
      actionKey: "finance.exchange_rate.append",
      entityType: "exchange_rate",
      entityId: rate.id,
      metadata: {
        baseCurrency: rate.baseCurrency,
        quoteCurrency: rate.quoteCurrency,
        rate: rate.rate,
        effectiveDate: rate.effectiveDate
      }
    });

    return { status: 201, body: { success: true, data: rate } };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("exchange_rates") || message.includes("does not exist")) {
      return {
        status: 503,
        body: {
          success: false,
          code: "INTERNAL_ERROR",
          error:
            "Exchange rate book requires migration 0074 (apply before deploy). Contact platform ops."
        }
      };
    }
    throw error;
  }
}
