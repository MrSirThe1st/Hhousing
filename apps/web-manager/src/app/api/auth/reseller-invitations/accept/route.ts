import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";
import { acceptResellerCustomerInvitationHandler } from "../../../../../api/reseller/reseller-invitations";
import { extractAuthSessionFromCookies } from "../../../../../auth/session-adapter";
import { writeWorkspaceMode } from "../../../../../lib/auth/workspace-mode";
import { getRequestBrandResolution } from "../../../../../lib/brand/resolve-request-brand";
import { writeSelectedOrganizationId } from "../../../../../lib/brand/organization-cookie";
import { createId, jsonResponse, parseJsonBody } from "../../../shared";

export async function POST(request: Request): Promise<Response> {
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
    return jsonResponse(401, {
      success: false,
      code: "UNAUTHORIZED",
      error: "Authentication required"
    });
  }

  const brandResolution = await getRequestBrandResolution();
  const requestBrandId =
    brandResolution.success
      ? brandResolution.brand.id
      : brandResolution.code === "repository_unavailable"
        ? null
        : brandResolution.code === "host_not_allowed" || brandResolution.code === "brand_inactive"
          ? "__host_not_allowlisted__"
          : null;

  const session = await extractAuthSessionFromCookies();
  const result = await acceptResellerCustomerInvitationHandler(body, session, {
    brandResellerRepository: createBrandResellerRepositoryFromEnv(process.env),
    requestBrandId,
    userId: user.id,
    userEmail: user.email,
    createId: () => createId("id")
  });

  if (result.body.success) {
    writeSelectedOrganizationId(cookieStore, result.body.data.organizationId);
    writeWorkspaceMode(cookieStore, "operator");
  }

  return jsonResponse(result.status, result.body);
}