import type { ApiResult } from "@hhousing/api-contracts";
import {
  createAuthRepositoryFromEnv,
  createOrganizationPropertyUnitRepositoryFromEnv,
  createTenantLeaseRepositoryFromEnv,
  createPaymentRepositoryFromEnv,
  createFinanceLedgerRepositoryFromEnv,
  createExchangeRateRepositoryFromEnv,
  createPawapayTransactionRepositoryFromEnv,
  createInvoiceRepositoryFromEnv,
  createExpenseRepositoryFromEnv,
  createMaintenanceRequestRepositoryFromEnv,
  createDocumentRepositoryFromEnv,
  createEmailTemplateRepositoryFromEnv,
  createMessageRepositoryFromEnv,
  createListingRepositoryFromEnv,
  createMarketplaceRepositoryFromEnv,
  createTaskRepositoryFromEnv,
  createCalendarEventRepositoryFromEnv,
  createTeamFunctionsRepositoryFromEnv,
  createAuditLogRepositoryFromEnv,
  createServiceProviderRepositoryFromEnv,
  type AuthRepository,
  type AuditLogRepository,
  type CalendarEventRepository,
  type OrganizationPropertyUnitRepository,
  type TenantLeaseRepository,
  type PaymentRepository,
  type FinanceLedgerRepository,
  type ExchangeRateRepository,
  type PawapayTransactionRepository,
  type InvoiceRepository,
  type ExpenseRepository,
  type MaintenanceRequestRepository,
  type DocumentRepository,
  type EmailTemplateRepository,
  type MessageRepository,
  type ListingRepository,
  type MarketplaceRepository,
  type TaskRepository,
  type ServiceProviderRepository,
  TeamFunctionsRepository
} from "@hhousing/data-access";

export function jsonResponse(status: number, body: unknown, request?: Request): Response {
  const headers = new Headers({
    "content-type": "application/json"
  });

  // Mobile routes often run behind Expo web; attach CORS when the caller passes the request.
  if (request) {
    headers.set("Access-Control-Allow-Origin", "*");
    headers.set("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization, Accept, X-Requested-With");
  }

  if (status === 204) {
    headers.delete("content-type");
    return new Response(null, { status, headers });
  }

  return new Response(JSON.stringify(body), {
    status,
    headers
  });
}

export function createId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function parseJsonBody(request: Request): Promise<unknown> {
  return request.json();
}

export function createRepositoryFromEnv(): ApiResult<OrganizationPropertyUnitRepository> {
  return createOrganizationPropertyUnitRepositoryFromEnv(process.env);
}

export function createAuthRepo(): AuthRepository {
  return createAuthRepositoryFromEnv(process.env);
}

export function createTenantLeaseRepo(): TenantLeaseRepository {
  return createTenantLeaseRepositoryFromEnv(process.env);
}

export function createPaymentRepo(): PaymentRepository {
  return createPaymentRepositoryFromEnv(process.env);
}

export function createFinanceLedgerRepo(): FinanceLedgerRepository {
  return createFinanceLedgerRepositoryFromEnv(process.env);
}

export function createExchangeRateRepo(): ExchangeRateRepository {
  return createExchangeRateRepositoryFromEnv(process.env);
}

export function createPawapayTransactionRepo(): PawapayTransactionRepository {
  return createPawapayTransactionRepositoryFromEnv(process.env);
}

export function createInvoiceRepo(): InvoiceRepository {
  return createInvoiceRepositoryFromEnv(process.env);
}

export function createExpenseRepo(): ExpenseRepository {
  return createExpenseRepositoryFromEnv(process.env);
}

export function createMaintenanceRepo(): MaintenanceRequestRepository {
  return createMaintenanceRequestRepositoryFromEnv(process.env);
}

export function createDocumentRepo(): DocumentRepository {
  return createDocumentRepositoryFromEnv(process.env);
}

export function createEmailTemplateRepo(): EmailTemplateRepository {
  return createEmailTemplateRepositoryFromEnv(process.env);
}

export function createMessageRepo(): MessageRepository {
  return createMessageRepositoryFromEnv(process.env);
}

export function createListingRepo(): ListingRepository {
  return createListingRepositoryFromEnv(process.env);
}

export function createMarketplaceRepo(): MarketplaceRepository {
  return createMarketplaceRepositoryFromEnv(process.env);
}

export function createTaskRepo(): TaskRepository {
  return createTaskRepositoryFromEnv(process.env);
}

export function createCalendarEventRepo(): CalendarEventRepository {
  return createCalendarEventRepositoryFromEnv(process.env);
}

export function createTeamFunctionsRepo(): TeamFunctionsRepository {
  return createTeamFunctionsRepositoryFromEnv(process.env);
}

export function createAuditLogRepo(): AuditLogRepository {
  return createAuditLogRepositoryFromEnv(process.env);
}

export function createServiceProviderRepo(): ServiceProviderRepository {
  return createServiceProviderRepositoryFromEnv(process.env);
}
