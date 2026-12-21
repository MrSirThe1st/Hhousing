import { headers } from "next/headers";

export async function readRequestPathname(): Promise<string | null> {
  try {
    const headerStore = await headers();
    return headerStore.get("x-hh-pathname") ?? headerStore.get("next-url") ?? null;
  } catch {
    return null;
  }
}
