import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { WORKSPACE_MODE_COOKIE } from "../../../lib/auth/workspace-mode";
import { clearSelectedOrganizationId } from "../../../lib/brand/organization-cookie";
import { DESKTOP_AUTH_COOKIE_NAME } from "../../../lib/desktop-auth/constants";
import { createSupabaseServerClient } from "../../../lib/supabase/server";

export async function POST(request: Request): Promise<Response> {
  // Same-origin browser requests only. Do not accept a cross-site form submission.
  if (request.headers.get("sec-fetch-site") === "cross-site" ||
      request.headers.get("x-haraka-auth-action") !== "sign-out") {
    return new Response(null, { status: 403 });
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error && !isAuthSessionMissingError(error)) {
    return new Response(null, { status: 503 });
  }

  const cookieStore = await cookies();
  clearSelectedOrganizationId(cookieStore);
  cookieStore.delete(WORKSPACE_MODE_COOKIE);
  cookieStore.delete(DESKTOP_AUTH_COOKIE_NAME);
  return new Response(null, { status: 204 });
}
