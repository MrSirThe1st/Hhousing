import { z } from "zod";
import type { ApiResult } from "@hhousing/api-contracts";
import type { TenantLeaseRepository } from "@hhousing/data-access";
import { normalizeTenantPhoneNumber } from "@hhousing/data-access";

function buildSyntheticEmail(phoneNormalized: string): string {
  return `${phoneNormalized}@phone.tenant.harakaproperty.local`;
}

const passwordSessionSchema = z.object({
  user: z.object({ id: z.string().min(1) }),
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  expires_in: z.number().optional()
});

const phoneLoginSchema = z.object({
  phone: z.string().trim().min(1),
  password: z.string().min(1)
});

async function createPasswordSession(params: {
  expectedUserId: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  email: string;
  password: string;
}): Promise<{ accessToken: string; refreshToken: string; expiresIn: number } | null> {
  const response = await fetch(`${params.supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      apikey: params.supabaseAnonKey
    },
    body: JSON.stringify({
      email: params.email,
      password: params.password
    })
  });

  if (!response.ok) {
    return null;
  }

  const parsed = passwordSessionSchema.safeParse(await response.json());
  if (!parsed.success || parsed.data.user.id !== params.expectedUserId) {
    return null;
  }

  const payload = parsed.data;
  return {
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token,
    expiresIn: payload.expires_in ?? 3600
  };
}

export interface LoginTenantWithPhonePasswordDeps {
  tenantRepository: TenantLeaseRepository;
  supabaseUrl: string;
  supabaseAnonKey: string;
  assertTenantAccess: (input: {
    userId: string;
    organizationId: string;
  }) => Promise<{ success: true } | { success: false; code: string; error: string }>;
}

export async function loginTenantWithPhonePassword(
  body: unknown,
  deps: LoginTenantWithPhonePasswordDeps
): Promise<{
  status: number;
  body: ApiResult<{
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
    tenantId: string;
    organizationId: string;
  }>;
}> {
  const parsed = phoneLoginSchema.safeParse(body);
  const phoneNormalized = parsed.success ? normalizeTenantPhoneNumber(parsed.data.phone) : null;
  if (!parsed.success || !phoneNormalized) {
    return {
      status: 400,
      body: {
        success: false,
        code: "VALIDATION_ERROR",
        error: "Numéro de téléphone et mot de passe requis"
      }
    };
  }

  const tenant = await deps.tenantRepository.findTenantByNormalizedPhone(phoneNormalized);
  if (!tenant || !tenant.authUserId || tenant.accountStatus === "deleted") {
    return {
      status: 401,
      body: {
        success: false,
        code: "UNAUTHORIZED",
        error: "Identifiants incorrects"
      }
    };
  }

  const emailsToTry = [
    tenant.email?.trim() || null,
    buildSyntheticEmail(phoneNormalized)
  ].filter((value, index, list): value is string => Boolean(value) && list.indexOf(value) === index);

  for (const email of emailsToTry) {
    const session = await createPasswordSession({
      supabaseUrl: deps.supabaseUrl,
      supabaseAnonKey: deps.supabaseAnonKey,
      email,
      expectedUserId: tenant.authUserId,
      password: parsed.data.password
    });

    if (!session) continue;

    const access = await deps.assertTenantAccess({
      userId: tenant.authUserId,
      organizationId: tenant.organizationId
    });
    if (!access.success) {
      return {
        status: 403,
        body: {
          success: false,
          code: access.code,
          error: access.error
        }
      };
    }

    return {
      status: 200,
      body: {
        success: true,
        data: {
          accessToken: session.accessToken,
          refreshToken: session.refreshToken,
          expiresIn: session.expiresIn,
          tenantId: tenant.id,
          organizationId: tenant.organizationId
        }
      }
    };
  }

  return {
    status: 401,
    body: {
      success: false,
      code: "UNAUTHORIZED",
      error: "Identifiants incorrects"
    }
  };
}
