import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { z } from "zod";
import { listAuthorizedWorkspaces } from "../../../../lib/auth/list-authorized-workspaces";
import {
  writeWorkspaceMode,
  type WorkspaceKind
} from "../../../../lib/auth/workspace-mode";
import { jsonResponse, parseJsonBody } from "../../shared";

async function requireUserId(): Promise<string | null> {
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
  return user?.id ?? null;
}

export async function GET(): Promise<Response> {
  const userId = await requireUserId();
  if (userId === null) {
    return jsonResponse(401, {
      success: false,
      code: "UNAUTHORIZED",
      error: "Authentication required"
    });
  }

  const workspaces = await listAuthorizedWorkspaces(userId);
  return jsonResponse(200, {
    success: true,
    data: {
      workspaces,
      canReseller: workspaces.some((workspace) => workspace.kind === "reseller"),
      canOperator: workspaces.some((workspace) => workspace.kind === "operator")
    }
  });
}

const postSchema = z.object({
  mode: z.enum(["platform", "reseller", "operator", "owner"])
});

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

  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse(400, {
      success: false,
      code: "VALIDATION_ERROR",
      error: parsed.error.issues[0]?.message ?? "Invalid workspace mode"
    });
  }

  const userId = await requireUserId();
  if (userId === null) {
    return jsonResponse(401, {
      success: false,
      code: "UNAUTHORIZED",
      error: "Authentication required"
    });
  }

  const workspaces = await listAuthorizedWorkspaces(userId);
  const requestedMode: WorkspaceKind = parsed.data.mode;
  const allowed = workspaces.find((workspace) => workspace.kind === requestedMode);
  if (!allowed) {
    return jsonResponse(403, {
      success: false,
      code: "FORBIDDEN",
      error: "Workspace is not available"
    });
  }

  const cookieStore = await cookies();
  writeWorkspaceMode(cookieStore, requestedMode);
  return jsonResponse(200, {
    success: true,
    data: { mode: requestedMode, href: allowed.href }
  });
}
