import { resolveAuthenticatedAppPath } from "../../../lib/desktop-auth/destination";
import { readHostnameFromRequest } from "../../../lib/maintenance/read-maintenance-edge";
import { createSupabaseServerClient } from "../../../lib/supabase/server";

export async function GET(request: Request): Promise<Response> {
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  const headers = { "Cache-Control": "private, no-store" };

  if (error || !user) {
    return new Response(null, { status: 401, headers });
  }

  const href = await resolveAuthenticatedAppPath(supabase, user.id, readHostnameFromRequest(request));
  return Response.json({ userId: user.id, href }, { headers });
}
