import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { z } from "zod";
import { getWorkspaceCapabilitiesForUser } from "../../../../lib/auth/workspace-capabilities";
import {
  readWorkspaceMode,
  writeWorkspaceMode,
  type WorkspaceMode
} from "../../../../lib/auth/workspace-mode";
import { jsonResponse, parseJsonBody } from "../../shared";

export async function GET(): Promise<Response> {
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

  const capabilities = await getWorkspaceCapabilitiesForUser(user.id);
  return jsonResponse(200, { success: true, data: capabilities });
}

const postSchema = z.object({
  mode: z.enum(["reseller", "operator"])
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

  const capabilities = await getWorkspaceCapabilitiesForUser(user.id);
  const requestedMode: WorkspaceMode = parsed.data.mode;

  if (requestedMode === "reseller" && !capabilities.canReseller) {
    return jsonResponse(403, {
      success: false,
      code: "FORBIDDEN",
      error: "Reseller workspace is not available"
    });
  }

  if (requestedMode === "operator" && !capabilities.canOperator) {
    return jsonResponse(403, {
      success: false,
      code: "FORBIDDEN",
      error: "Operator workspace is not available"
    });
  }

  writeWorkspaceMode(cookieStore, requestedMode);
  return jsonResponse(200, {
    success: true,
    data: { mode: readWorkspaceMode(cookieStore) }
  });
}