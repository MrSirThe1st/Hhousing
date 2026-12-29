export const QUERY_STALE_MS = 30_000;

type CacheEntry<T> = {
  userId: string;
  data: T;
  updatedAt: number;
};

const cache = new Map<string, CacheEntry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();
const listeners = new Set<() => void>();
let generation = 0;

export function queryCacheGeneration(): number {
  return generation;
}

function scopedKey(userId: string, resource: string): string {
  return `${userId}::${resource}`;
}

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeQueryCache(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function readQueryCache<T>(userId: string, resource: string): T | undefined {
  const entry = cache.get(scopedKey(userId, resource));
  if (!entry || entry.userId !== userId) {
    return undefined;
  }
  return entry.data as T;
}

export function isQueryFresh(userId: string, resource: string, staleMs = QUERY_STALE_MS): boolean {
  const entry = cache.get(scopedKey(userId, resource));
  if (!entry || entry.userId !== userId) {
    return false;
  }
  return Date.now() - entry.updatedAt < staleMs;
}

export function writeQueryCache<T>(userId: string, resource: string, data: T, expectedGeneration = generation): void {
  if (expectedGeneration !== generation) {
    return;
  }
  cache.set(scopedKey(userId, resource), {
    userId,
    data,
    updatedAt: Date.now()
  });
  notify();
}

export function invalidateQueryCache(userId: string, resourcePrefix?: string): void {
  for (const key of [...cache.keys()]) {
    if (!key.startsWith(`${userId}::`)) {
      continue;
    }
    if (!resourcePrefix || key.slice(userId.length + 2).startsWith(resourcePrefix)) {
      cache.delete(key);
    }
  }
  notify();
}

export function clearQueryCache(): void {
  generation += 1;
  cache.clear();
  inflight.clear();
  notify();
}

export async function dedupedQuery<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  const existing = inflight.get(key);
  if (existing) {
    return existing as Promise<T>;
  }

  const pending = fetcher().finally(() => {
    if (inflight.get(key) === pending) {
      inflight.delete(key);
    }
  });
  inflight.set(key, pending);
  return pending;
}

export function queryCacheSize(): number {
  return cache.size;
}

export async function cachedGetWithAuth<T>(
  userId: string,
  path: string,
  fetcher: () => Promise<{ success: true; data: T } | { success: false; code: string; error: string }>,
  force = false
): Promise<{ success: true; data: T } | { success: false; code: string; error: string }> {
  if (!force) {
    const cached = readQueryCache<{ success: true; data: T }>(userId, path);
    if (cached?.success && isQueryFresh(userId, path)) {
      return cached;
    }
  }

  const startedGeneration = generation;
  return dedupedQuery(`${userId}::${path}::fetch`, async () => {
    const result = await fetcher();
    if (result.success) {
      writeQueryCache(userId, path, result, startedGeneration);
    }
    return result;
  });
}
