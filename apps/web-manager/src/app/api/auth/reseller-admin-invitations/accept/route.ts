import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { acceptResellerAdminInvitationHandler } from "../../../../../api/reseller/reseller-console";
import { jsonResponse, parseJsonBody } from "../../../shared";
import { getRequestBrandResolution } from "../../../../../lib/brand/resolve-request-brand";
import { requestBrandIdForAuthorization } from "../../../../../lib/brand/request-brand-filter";
import { writeWorkspaceMode } from "../../../../../lib/auth/workspace-mode";
import {
  createBrandResellerRepositoryFromEnv,
  createPlatformAdminRepositoryFromEnv
} from "@hhousing/data-access";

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
  try {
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
    const brandResolution = await getRequestBrandResolution();
    const platformRepo = createPlatformAdminRepositoryFromEnv(process.env);
    const result = await acceptResellerAdminInvitationHandler(user?.id ?? null, body, {
      brandResellerRepository: createBrandResellerRepositoryFromEnv(process.env),
      requestBrandId: requestBrandIdForAuthorization(brandResolution),
      createPlatformAuditLog: (input) => platformRepo.createPlatformAuditLog(input),
      isUserSuspended: (userId) => platformRepo.isUserSuspended(userId)
    });
    if (result.body.success) {
      writeWorkspaceMode(cookieStore, "reseller");
    }
    return jsonResponse(result.status, result.body);
  } catch (error) {
    console.error("POST /api/auth/reseller-admin-invitations/accept failed", error);
    return jsonResponse(500, {
      success: false,
      code: "INTERNAL_ERROR",
      error: "Failed to accept invitation"
    });
  }
}
