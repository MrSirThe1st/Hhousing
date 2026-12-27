import i18n from "@/i18n";
import { env } from "./env";
import { supabase } from "./supabase";

// ApiResult type definition (inlined to avoid workspace dependency in EAS builds)
export type ApiResult<T> =
  | { success: true; data: T }
  | { success: false; code: string; error: string };

const REQUEST_TIMEOUT_MS = 20_000;

// Never display server payloads, redirect URLs or invitation query strings in the UI.
function apiError(code: string, message?: string): ApiResult<never> {
  const { t } = i18n;
  const knownMessages: Record<string, string> = {
    "Identifiants incorrects": "auth.invalidCredentials",
    "Current password is incorrect": "biometric.wrongPassword",
    "New password must be different from the current password": "auth.passwordMustDiffer",
    "Current password must be at least 8 characters": "auth.passwordTooShort",
    "New password must be at least 8 characters": "auth.passwordTooShort",
    "Password updated, but we could not refresh your session. Please sign in again.": "auth.passwordUpdatedSignIn",
    "No active lease found": "home.noLeaseLinked",
    "Invitation not found or expired": "auth.invalidLink",
    "Un numéro de téléphone valide est requis pour activer WhatsApp": "errors.phoneInvalid"
  };
  const byCode: Record<string, string> = {
    UNAUTHORIZED: "common.sessionExpired",
    FORBIDDEN: "errors.accessBody",
    NOT_FOUND: "errors.notFoundBody",
    GONE: "errors.goneBody",
    SERVICE_UNAVAILABLE: "errors.maintenanceBody",
    NETWORK_ERROR: "errors.networkUnreachable"
  };
  const key = message && Object.hasOwn(knownMessages, message) ? knownMessages[message] : undefined;
  const fallback = Object.hasOwn(byCode, code) ? byCode[code] : undefined;
  return { success: false, code, error: t(key ?? fallback ?? "errors.genericBody") };
}

async function sendRequest<T>(
  path: string,
  init: RequestInit,
  requiresAuth: boolean,
  signal: AbortSignal
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (requiresAuth) {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return apiError("UNAUTHORIZED");
    headers.Authorization = `Bearer ${session.access_token}`;
  }

  // Pin calls to the configured host. Retrying against a different deployment can
  // forward credentials or replay a mutation that already succeeded.
  if (signal.aborted) return apiError("NETWORK_ERROR");
  const response = await fetch(`${env.apiBaseUrl}${path}`, { ...init, headers, signal });
  if (response.status === 503) return apiError("SERVICE_UNAVAILABLE");
  if (!response.headers.get("content-type")?.includes("application/json")) {
    return apiError(response.status === 404 ? "NOT_FOUND" : "INTERNAL_ERROR");
  }

  const body = await response.json().catch(() => null) as ApiResult<T> | null;
  if (body?.success === false && typeof body.code === "string") {
    return apiError(body.code, body.error);
  }
  if (!response.ok || body?.success !== true || !("data" in body)) {
    return apiError("INTERNAL_ERROR");
  }
  return body;
}

async function request<T>(
  path: string,
  init: RequestInit,
  requiresAuth: boolean
): Promise<ApiResult<T>> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Also bound auth refresh and body parsing, which may outlive a fetch abort.
  const timeout = new Promise<ApiResult<never>>((resolve) => {
    timer = setTimeout(() => {
      resolve({
        success: false,
        code: "REQUEST_TIMEOUT",
        error: i18n.t(init.method === "GET" ? "errors.timeoutBody" : "errors.timeoutWrite")
      });
      controller.abort();
    }, REQUEST_TIMEOUT_MS);
  });
  try {
    return await Promise.race([sendRequest<T>(path, init, requiresAuth, controller.signal), timeout]);
  } catch {
    return apiError("NETWORK_ERROR");
  } finally {
    clearTimeout(timer);
  }
}

export async function getWithoutAuth<T>(path: string): Promise<ApiResult<T>> {
  return request<T>(
    path,
    {
      method: "GET"
    },
    false
  );
}

export async function postWithoutAuth<T>(path: string, body: unknown): Promise<ApiResult<T>> {
  return request<T>(
    path,
    {
      method: "POST",
      body: JSON.stringify(body)
    },
    false
  );
}

export async function getWithAuth<T>(path: string): Promise<ApiResult<T>> {
  return request<T>(
    path,
    {
      method: "GET"
    },
    true
  );
}

export async function postWithAuth<T>(path: string, body: unknown): Promise<ApiResult<T>> {
  return request<T>(
    path,
    {
      method: "POST",
      body: JSON.stringify(body)
    },
    true
  );
}

export async function patchWithAuth<T>(path: string, body: unknown): Promise<ApiResult<T>> {
  return request<T>(
    path,
    {
      method: "PATCH",
      body: JSON.stringify(body)
    },
    true
  );
}
