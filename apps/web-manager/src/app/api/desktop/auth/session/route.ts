import { headers } from "next/headers";
import { createSupabaseServerClient } from "../../../../../lib/supabase/server";
import { resolveAuthenticatedAppPath } from "../../../../../lib/desktop-auth/destination";
import { readHostnameFromHeaders } from "../../../../../lib/maintenance/read-maintenance-edge";

export async function GET(): Promise<Response> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return Response.json(
      { authenticated: false },
      { headers: { "cache-control": "no-store" } }
    );
  }

  const headerStore = await headers();
  const next = await resolveAuthenticatedAppPath(
    supabase,
    user.id,
    readHostnameFromHeaders((name) => headerStore.get(name))
  );
  return Response.json(
    { authenticated: true, next },
    { headers: { "cache-control": "no-store" } }
  );
}
