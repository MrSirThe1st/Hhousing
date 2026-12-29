import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/contexts/auth-context";
import {
  dedupedQuery,
  isQueryFresh,
  queryCacheGeneration,
  readQueryCache,
  subscribeQueryCache,
  writeQueryCache
} from "@/lib/query-cache";

export type CachedLoadFailure = {
  error: string;
  code: string | null;
  offline: boolean;
};

export type CachedLoadResult<T> =
  | { ok: true; data: T }
  | ({ ok: false } & CachedLoadFailure);

type UseCachedScreenDataOptions<T> = {
  resource: string;
  enabled?: boolean;
  loader: (options: { force: boolean }) => Promise<CachedLoadResult<T>>;
};

type UseCachedScreenDataResult<T> = {
  data: T | null;
  hasData: boolean;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  errorCode: string | null;
  isOffline: boolean;
  refresh: () => Promise<void>;
  reload: () => Promise<void>;
};

export function useCachedScreenData<T>({
  resource,
  enabled = true,
  loader
}: UseCachedScreenDataOptions<T>): UseCachedScreenDataResult<T> {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const cached = userId ? readQueryCache<T>(userId, resource) : undefined;
  const [data, setData] = useState<T | null>(cached ?? null);
  const [isLoading, setIsLoading] = useState(cached === undefined);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const dataRef = useRef(data);
  dataRef.current = data;
  const userIdRef = useRef(userId);
  userIdRef.current = userId;

  const applyFailure = useCallback((failure: CachedLoadFailure, keepContent: boolean): void => {
    setError(failure.error);
    setErrorCode(failure.code);
    setIsOffline(failure.offline);
    if (!keepContent) {
      setData(null);
    }
  }, []);

  const run = useCallback(async (mode: "initial" | "refresh" | "background"): Promise<void> => {
    if (!userId || !enabled) {
      return;
    }

    const keepContent = dataRef.current !== null || readQueryCache<T>(userId, resource) !== undefined;
    if (mode === "refresh") {
      setIsRefreshing(true);
    } else if (mode === "initial" && !keepContent) {
      setIsLoading(true);
    }

    const startedGeneration = queryCacheGeneration();
    try {
      const result = await dedupedQuery(`${userId}::${resource}::fetch`, () =>
        loaderRef.current({ force: mode !== "initial" })
      );
      if (userIdRef.current !== userId || startedGeneration !== queryCacheGeneration()) {
        return;
      }
      if (result.ok) {
        writeQueryCache(userId, resource, result.data, startedGeneration);
        setData(result.data);
        setError(null);
        setErrorCode(null);
        setIsOffline(false);
        return;
      }
      applyFailure(result, keepContent);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [applyFailure, enabled, resource, userId]);

  useEffect(() => {
    if (!userId || !enabled) {
      setData(null);
      setIsLoading(false);
      return;
    }

    const existing = readQueryCache<T>(userId, resource);
    if (existing !== undefined) {
      setData(existing);
      setIsLoading(false);
      if (!isQueryFresh(userId, resource)) {
        void run("background");
      }
      return;
    }

    void run("initial");
  }, [enabled, resource, run, userId]);

  useEffect(() => {
    return subscribeQueryCache(() => {
      if (!userId) {
        setData(null);
        return;
      }
      const next = readQueryCache<T>(userId, resource);
      if (next !== undefined) {
        setData(next);
        return;
      }
      if (dataRef.current !== null) {
        void run("background");
      }
    });
  }, [resource, run, userId]);

  const refresh = useCallback(async (): Promise<void> => {
    await run("refresh");
  }, [run]);

  const reload = useCallback(async (): Promise<void> => {
    await run(dataRef.current !== null ? "background" : "initial");
  }, [run]);

  return {
    data,
    hasData: data !== null,
    isLoading: isLoading && data === null,
    isRefreshing,
    error,
    errorCode,
    isOffline,
    refresh,
    reload
  };
}
