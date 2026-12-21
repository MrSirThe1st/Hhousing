import {
  createBrandResellerRepositoryFromEnv,
  createPlatformAdminRepositoryFromEnv
} from "@hhousing/data-access";
import { getRequestBrandResolution } from "../../../lib/brand/resolve-request-brand";
import { requestBrandIdForAuthorization } from "../../../lib/brand/request-brand-filter";
import type { ResellerHandlerDeps } from "../../../api/reseller/reseller-admin";

export async function createResellerRouteDeps(): Promise<ResellerHandlerDeps> {
  const brandResolution = await getRequestBrandResolution();
  const requestBrandId = requestBrandIdForAuthorization(brandResolution);

  const platformRepo = createPlatformAdminRepositoryFromEnv(process.env);

  return {
    brandResellerRepository: createBrandResellerRepositoryFromEnv(process.env),
    requestBrandId,
    createPlatformAuditLog: (input) => platformRepo.createPlatformAuditLog(input)
  };
}
