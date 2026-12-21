import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import {
  createOrganizationPropertyUnitRepositoryFromEnv,
  createOwnerPortalAccessRepositoryFromEnv,
  createPlatformAdminRepositoryFromEnv,
  type OwnerPortalAccessRecord
} from "@hhousing/data-access";
import { getRequestBrandResolution } from "../brand/resolve-request-brand";
import { requestBrandIdForAuthorization } from "../brand/request-brand-filter";

export interface OwnerPortalSession {
  userId: string;
  accesses: OwnerPortalAccessRecord[];
}

async function filterOwnerPortalAccesses(
  accesses: OwnerPortalAccessRecord[]
): Promise<OwnerPortalAccessRecord[]> {
  const brandResolution = await getRequestBrandResolution();
  const requestBrandId = requestBrandIdForAuthorization(brandResolution);
  const orgRepoResult = createOrganizationPropertyUnitRepositoryFromEnv(process.env);
  if (!orgRepoResult.success) {
    return [];
  }

  const filtered: OwnerPortalAccessRecord[] = [];
  for (const access of accesses) {
    try {
      const organization = await orgRepoResult.data.getOrganizationById(access.organizationId);
      if (!organization || organization.status === "suspended") {
        continue;
      }
      const brandId = organization.brandId && organization.brandId.length > 0
        ? organization.brandId
        : "brand_haraka";
      if (brandId !== requestBrandId) {
        continue;
      }
      filtered.push(access);
    } catch {
      continue;
    }
  }
  return filtered;
}

const getOwnerPortalSessionCached = cache(async (): Promise<OwnerPortalSession | null> => {
  const cookieStore = await cookies();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll() {
          // no-op in server components
        }
      }
    }
  );

  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  try {
    const platformRepo = createPlatformAdminRepositoryFromEnv(process.env);
    if (await platformRepo.isUserSuspended(user.id)) {
      return null;
    }
  } catch {
    return null;
  }

  const repository = createOwnerPortalAccessRepositoryFromEnv(process.env);
  const accesses = await filterOwnerPortalAccesses(
    await repository.listOwnerPortalAccessesByUserId(user.id)
  );
  if (accesses.length === 0) {
    return null;
  }

  return {
    userId: user.id,
    accesses
  };
});

export async function getOwnerPortalSession(): Promise<OwnerPortalSession | null> {
  return getOwnerPortalSessionCached();
}
