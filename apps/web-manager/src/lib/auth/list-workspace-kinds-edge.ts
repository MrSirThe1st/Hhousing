import type { SupabaseClient } from "@supabase/supabase-js";
import type { WorkspaceKind } from "./workspace-mode";

type QueryClient = Pick<SupabaseClient, "from">;

async function resolveRequestBrandId(
  supabase: QueryClient,
  hostname: string | null
): Promise<string | null> {
  if (!hostname) {
    return null;
  }

  try {
    const { data, error } = await supabase
      .from("public_brand_maintenance")
      .select("brand_id, brand_status")
      .eq("hostname", hostname)
      .maybeSingle();
    if (error || !data || data.brand_status !== "active" || typeof data.brand_id !== "string") {
      return null;
    }
    return data.brand_id;
  } catch {
    return null;
  }
}

function organizationMatchesBrand(
  brandId: string | null | undefined,
  requestBrandId: string
): boolean {
  if (brandId == null || brandId === "") {
    return requestBrandId === "brand_haraka";
  }
  return brandId === requestBrandId;
}

export async function listWorkspaceKindsFromSupabase(
  supabase: QueryClient,
  userId: string,
  hostname: string | null
): Promise<WorkspaceKind[]> {
  const kinds: WorkspaceKind[] = [];

  try {
    const { data } = await supabase
      .from("platform_admins")
      .select("user_id")
      .eq("user_id", userId)
      .eq("status", "active")
      .limit(1);
    if ((data?.length ?? 0) > 0) {
      kinds.push("platform");
    }
  } catch {
    // Platform admin lookup failed.
  }

  const requestBrandId = await resolveRequestBrandId(supabase, hostname);
  if (!requestBrandId) {
    return kinds;
  }

  try {
    const { data } = await supabase
      .from("public_reseller_admin_workspaces")
      .select("reseller_id")
      .eq("brand_id", requestBrandId)
      .limit(1);
    if ((data?.length ?? 0) > 0) {
      kinds.push("reseller");
    }
  } catch {
    // Reseller workspace view unavailable.
  }

  try {
    const { data: memberships } = await supabase
      .from("organization_memberships")
      .select("organization_id")
      .eq("user_id", userId)
      .eq("status", "active")
      .eq("role", "operator");
    const organizationIds = (memberships ?? [])
      .map((row) => row.organization_id)
      .filter((id): id is string => typeof id === "string" && id.length > 0);
    if (organizationIds.length > 0) {
      const { data: organizations } = await supabase
        .from("organizations")
        .select("id, brand_id, status")
        .in("id", organizationIds);
      const usable = (organizations ?? []).some(
        (organization) =>
          organization.status === "active"
          && organizationMatchesBrand(organization.brand_id, requestBrandId)
      );
      if (usable) {
        kinds.push("operator");
      }
    }
  } catch {
    // Operator membership lookup failed.
  }

  try {
    const { data } = await supabase
      .from("public_owner_portal_workspaces")
      .select("organization_id")
      .eq("brand_id", requestBrandId)
      .eq("organization_status", "active")
      .limit(1);
    if ((data?.length ?? 0) > 0) {
      kinds.push("owner");
    }
  } catch {
    // Owner portal workspace view unavailable.
  }

  return kinds;
}
