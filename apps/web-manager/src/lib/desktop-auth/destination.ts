import type { SupabaseClient } from "@supabase/supabase-js";
import { listWorkspaceKindsFromSupabase } from "../auth/list-workspace-kinds-edge";
import { workspaceHomePath } from "../auth/workspace-mode";

export async function resolveAuthenticatedAppPath(
  supabase: SupabaseClient,
  userId: string,
  hostname: string | null
): Promise<string> {
  const kinds = await listWorkspaceKindsFromSupabase(supabase, userId, hostname);
  if (kinds.length >= 2) {
    return "/select-workspace";
  }
  if (kinds.length === 1 && kinds[0]) {
    return workspaceHomePath(kinds[0]);
  }
  return "/account-type";
}
