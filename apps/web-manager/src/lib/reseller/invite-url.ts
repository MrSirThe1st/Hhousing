import type { BrandHost, BrandHostEnvironment } from "@hhousing/domain";
import type { BrandResellerRepository } from "@hhousing/data-access";

type InviteUrlEnv = {
  VERCEL_ENV?: string;
  PORT?: string;
  NEXT_PUBLIC_APP_URL?: string;
};

function readEnv(env: InviteUrlEnv | undefined, key: keyof InviteUrlEnv): string | undefined {
  if (env) {
    return env[key];
  }
  if (key === "VERCEL_ENV") {
    return process.env.VERCEL_ENV;
  }
  if (key === "PORT") {
    return process.env.PORT;
  }
  return process.env.NEXT_PUBLIC_APP_URL;
}

export function currentBrandHostEnvironment(
  env?: InviteUrlEnv
): BrandHostEnvironment {
  const vercelEnv = readEnv(env, "VERCEL_ENV");
  if (vercelEnv === "production") {
    return "production";
  }
  if (vercelEnv === "preview") {
    return "preview";
  }
  return "development";
}

function isLocalHostname(hostname: string): boolean {
  return hostname === "localhost" || hostname.endsWith(".localhost");
}

function localPort(env?: InviteUrlEnv): string | null {
  const explicit = readEnv(env, "PORT")?.trim();
  if (explicit && /^\d+$/.test(explicit)) {
    return explicit;
  }
  const appUrl = readEnv(env, "NEXT_PUBLIC_APP_URL")?.trim();
  if (!appUrl) {
    return null;
  }
  try {
    const parsed = new URL(appUrl);
    if (isLocalHostname(parsed.hostname) && parsed.port) {
      return parsed.port;
    }
  } catch {
    return null;
  }
  return null;
}

export function selectTrustedResellerHost(
  hosts: readonly BrandHost[],
  resellerId: string,
  environment: BrandHostEnvironment
): BrandHost | null {
  const eligible = hosts.filter(
    (host) =>
      host.environment === environment
      && (host.resellerId == null || host.resellerId === resellerId)
  );
  const resellerHosts = eligible.filter((host) => host.resellerId === resellerId);
  const pool = resellerHosts.length > 0 ? resellerHosts : eligible.filter((host) => host.resellerId == null);
  return pool.find((host) => host.isPrimary) ?? pool[0] ?? null;
}

export function brandHostToInviteOrigin(
  hostname: string,
  env?: InviteUrlEnv
): string {
  const normalized = hostname.trim().toLowerCase();
  if (!normalized || normalized.includes("/") || normalized.includes(":")) {
    throw new Error("RESELLER_ADMIN_INVITE_HOST_INVALID");
  }
  if (isLocalHostname(normalized)) {
    const port = localPort(env);
    return port ? `http://${normalized}:${port}` : `http://${normalized}`;
  }
  return `https://${normalized}`;
}

export async function resolveResellerStaffInviteBaseUrl(input: {
  brandId: string;
  resellerId: string;
  repository: Pick<BrandResellerRepository, "listBrandHosts">;
  env?: InviteUrlEnv;
}): Promise<string> {
  const env = input.env;
  const hosts = await input.repository.listBrandHosts(input.brandId);
  const host = selectTrustedResellerHost(
    hosts,
    input.resellerId,
    currentBrandHostEnvironment(env)
  );
  if (!host) {
    throw new Error("RESELLER_ADMIN_INVITE_HOST_UNAVAILABLE");
  }
  return `${brandHostToInviteOrigin(host.hostname, env)}/activate-reseller-admin`;
}
