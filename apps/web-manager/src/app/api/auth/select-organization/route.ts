import { cookies } from "next/headers";
import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";
import { subscriptionAllowsOperatorAccess } from "@hhousing/domain";
import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import { createRepositoryFromEnv } from "../../shared";
import { getRequestBrandResolution } from "../../../../lib/brand/resolve-request-brand";
import { writeSelectedOrganizationId } from "../../../../lib/brand/organization-cookie";

export async function POST(request: Request): Promise<Response> {
  const session = await extractAuthSessionFromCookies();
  if (session === null) {
    return new Response(
      JSON.stringify({
        success: false,
        code: "UNAUTHORIZED",
        error: "Authentication required"
      }),
      { status: 401, headers: { "Content-Type": "application/json" } }
    );
  }

  if (
    session.role === "platform_admin"
    || session.role === "reseller_admin"
    || session.role === "marketplace_user"
    || session.role === "tenant"
  ) {
    return new Response(
      JSON.stringify({
        success: false,
        code: "FORBIDDEN",
        error: "Organization selection is only available to operators"
      }),
      { status: 403, headers: { "Content-Type": "application/json" } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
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

  const organizationId =
    typeof body === "object"
    && body !== null
    && "organizationId" in body
    && typeof (body as { organizationId: unknown }).organizationId === "string"
      ? (body as { organizationId: string }).organizationId.trim()
      : "";

  if (!organizationId) {
    return new Response(
      JSON.stringify({
        success: false,
        code: "VALIDATION_ERROR",
        error: "organizationId is required"
      }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const membership = session.memberships.find((m) => m.organizationId === organizationId);
  if (!membership) {
    return new Response(
      JSON.stringify({
        success: false,
        code: "FORBIDDEN",
        error: "Organization is not in your brand-scoped memberships"
      }),
      { status: 403, headers: { "Content-Type": "application/json" } }
    );
  }

  const brandResolution = await getRequestBrandResolution();
  const orgRepo = createRepositoryFromEnv();
  if (!orgRepo.success) {
    return new Response(
      JSON.stringify({
        success: false,
        code: "INTERNAL_ERROR",
        error: "Organization repository unavailable"
      }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  let organization;
  try {
    organization = await orgRepo.data.getOrganizationById(organizationId);
  } catch {
    organization = null;
  }

  if (!organization || organization.status === "suspended") {
    return new Response(
      JSON.stringify({
        success: false,
        code: "FORBIDDEN",
        error: "Organization is not available"
      }),
      { status: 403, headers: { "Content-Type": "application/json" } }
    );
  }

  if (brandResolution.success) {
    if (organization.brandId && organization.brandId !== brandResolution.brand.id) {
      return new Response(
        JSON.stringify({
          success: false,
          code: "FORBIDDEN",
          error: "Organization brand does not match request host"
        }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      );
    }
  } else if (
    brandResolution.code === "host_not_allowed"
    || brandResolution.code === "brand_inactive"
  ) {
    return new Response(
      JSON.stringify({
        success: false,
        code: "FORBIDDEN",
        error: "Request host is not allowlisted for brand operations"
      }),
      { status: 403, headers: { "Content-Type": "application/json" } }
    );
  }

  if (organization.resellerId) {
    try {
      const brandRepo = createBrandResellerRepositoryFromEnv(process.env);
      const subscription = await brandRepo.getOrganizationSubscription(organizationId);
      if (
        !subscription
        || !subscriptionAllowsOperatorAccess(subscription.status)
      ) {
        return new Response(
          JSON.stringify({
            success: false,
            code: "FORBIDDEN",
            error: "Organization subscription does not allow operator access"
          }),
          { status: 403, headers: { "Content-Type": "application/json" } }
        );
      }
    } catch {
      return new Response(
        JSON.stringify({
          success: false,
          code: "FORBIDDEN",
          error: "Unable to verify organization subscription"
        }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      );
    }
  }

  const cookieStore = await cookies();
  writeSelectedOrganizationId(cookieStore, organizationId);

  return new Response(
    JSON.stringify({
      success: true,
      data: { organizationId }
    }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
}
