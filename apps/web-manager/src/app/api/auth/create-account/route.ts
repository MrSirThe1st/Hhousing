import { parseCreateOperatorAccountInput } from "@hhousing/api-contracts";
import {
  createAuthRepositoryFromEnv,
  createBrandResellerRepositoryFromEnv
} from "@hhousing/data-access";
import { randomUUID } from "crypto";
import { cookies, headers } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import {
  captureServerEvent,
  captureServerException,
  readPostHogDistinctId
} from "../../../../lib/posthog-server";
import {
  getRequestBrandResolution,
  isHarakaDirectBrand,
  readRequestHostname
} from "../../../../lib/brand/resolve-request-brand";
import { canPublicSelfServe } from "../../../../lib/brand/registration-policy";

function mapErrorCodeToHttpStatus(code: string): number {
  if (code === "UNAUTHORIZED") {
    return 401;
  }

  if (
    code === "FORBIDDEN"
    || code === "RESELLER_HOST_SELF_SERVE_DISABLED"
    || code === "RESELLER_ATTRIBUTION_AMBIGUOUS"
  ) {
    return 403;
  }

  if (code === "VALIDATION_ERROR") {
    return 400;
  }

  if (code === "NOT_FOUND") {
    return 404;
  }

  return 422;
}

export async function POST(request: Request): Promise<Response> {
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        }
      }
    }
  );

  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (user === null) {
    return new Response(
      JSON.stringify({
        success: false,
        code: "UNAUTHORIZED",
        error: "Authentication required"
      }),
      { status: 401, headers: { "Content-Type": "application/json" } }
    );
  }

  const userId = user.id;

  const brandResolution = await getRequestBrandResolution();
  let resellerAttribution: Awaited<
    ReturnType<
      ReturnType<typeof createBrandResellerRepositoryFromEnv>["resolveResellerAttribution"]
    >
  > = null;

  if (brandResolution.success) {
    if (!isHarakaDirectBrand(brandResolution.brand)) {
      try {
        const headerStore = await headers();
        const hostname = readRequestHostname(headerStore);
        if (!hostname) {
          return new Response(
            JSON.stringify({
              success: false,
              code: "RESELLER_HOST_SELF_SERVE_DISABLED",
              error:
                "La création de compte en libre-service n'est pas disponible sur cet hôte."
            }),
            { status: 403, headers: { "Content-Type": "application/json" } }
          );
        }
        const brandRepo = createBrandResellerRepositoryFromEnv(process.env);
        resellerAttribution = await brandRepo.resolveResellerAttribution(hostname);
        if (
          !canPublicSelfServe({
            isHarakaDirect: false,
            reseller: resellerAttribution?.reseller ?? null
          })
        ) {
          return new Response(
            JSON.stringify({
              success: false,
              code: "RESELLER_HOST_SELF_SERVE_DISABLED",
              error:
                "La création de compte en libre-service n'est pas disponible sur cet hôte. Utilisez une invitation."
            }),
            { status: 403, headers: { "Content-Type": "application/json" } }
          );
        }
      } catch {
        return new Response(
          JSON.stringify({
            success: false,
            code: "RESELLER_HOST_SELF_SERVE_DISABLED",
            error:
              "La création de compte en libre-service n'est pas disponible sur cet hôte. Utilisez une invitation."
          }),
          { status: 403, headers: { "Content-Type": "application/json" } }
        );
      }
    }
  } else if (brandResolution.code === "host_not_allowed" || brandResolution.code === "brand_inactive") {
    return new Response(
      JSON.stringify({
        success: false,
        code: "RESELLER_HOST_SELF_SERVE_DISABLED",
        error:
          "La création de compte en libre-service n'est pas disponible sur cet hôte."
      }),
      { status: 403, headers: { "Content-Type": "application/json" } }
    );
  }
  // repository_unavailable / hostname_missing → allow interim Haraka self-serve

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return new Response(
      JSON.stringify({
        success: false,
        code: "VALIDATION_ERROR",
        error: "Invalid JSON"
      }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const parsed = parseCreateOperatorAccountInput(input);
  if (!parsed.success) {
    return new Response(
      JSON.stringify(parsed),
      { status: mapErrorCodeToHttpStatus(parsed.code), headers: { "Content-Type": "application/json" } }
    );
  }

  try {
    const canOwnProperties = parsed.data.platformExperience !== "entreprise"
      ? true
      : true;

    if (resellerAttribution) {
      const brandRepo = createBrandResellerRepositoryFromEnv(process.env);
      const defaultPackage = await brandRepo.getDefaultPackageForReseller(
        resellerAttribution.reseller.id
      );
      if (!defaultPackage) {
        return new Response(
          JSON.stringify({
            success: false,
            code: "VALIDATION_ERROR",
            error: "Aucun forfait par défaut n'est configuré pour ce partenaire."
          }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }

      const result = await brandRepo.createPublicResellerOrganization({
        organizationId: randomUUID(),
        membershipId: randomUUID(),
        subscriptionId: randomUUID(),
        name: parsed.data.organizationName,
        brandId: resellerAttribution.brand.id,
        resellerId: resellerAttribution.reseller.id,
        adminUserId: userId,
        adminRole: "property_manager",
        canOwnProperties,
        contactEmail: user.email ?? null,
        packageId: defaultPackage.id
      });

      await captureServerEvent({
        distinctId: readPostHogDistinctId(request, userId),
        event: "operator_account_created",
        properties: {
          platform_experience: parsed.data.platformExperience,
          source: "api_reseller_public",
          reseller_id: resellerAttribution.reseller.id
        }
      });

      return new Response(
        JSON.stringify({
          success: true,
          data: result
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    const authRepo = createAuthRepositoryFromEnv(process.env);

    const result = await authRepo.createOperatorAccount({
      organizationId: randomUUID(),
      organizationName: parsed.data.organizationName,
      platformExperience: parsed.data.platformExperience,
      membershipId: randomUUID(),
      userId,
      role: "property_manager",
      canOwnProperties: true
    });

    await captureServerEvent({
      distinctId: readPostHogDistinctId(request, userId),
      event: "operator_account_created",
      properties: {
        platform_experience: parsed.data.platformExperience,
        source: "api"
      }
    });

    return new Response(
      JSON.stringify({
        success: true,
        data: result
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Failed to create operator account", error);
    await captureServerException(error, readPostHogDistinctId(request, userId));
    if (error instanceof Error && error.message === "ORGANIZATION_ALREADY_EXISTS") {
      return new Response(
        JSON.stringify({
          success: false,
          code: "VALIDATION_ERROR",
          error: "Une organisation avec ce nom existe déjà."
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }
    if (
      error instanceof Error
      && (error.message === "COMMERCIAL_PACKAGE_NOT_ACTIVE"
        || error.message === "PUBLIC_REGISTRATION_REQUIRES_DEFAULT_PACKAGE"
        || error.message === "COMMERCIAL_PACKAGE_NOT_FOUND")
    ) {
      return new Response(
        JSON.stringify({
          success: false,
          code: "VALIDATION_ERROR",
          error: "Le forfait commercial n'est pas disponible pour l'inscription."
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }
    return new Response(
      JSON.stringify({
        success: false,
        code: "INTERNAL_ERROR",
        error: "Failed to create account"
      }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}
