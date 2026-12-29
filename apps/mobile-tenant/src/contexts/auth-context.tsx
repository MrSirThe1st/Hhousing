import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { PropsWithChildren } from "react";
import { AppState } from "react-native";
import * as SplashScreen from "expo-splash-screen";
import { useTranslation } from "react-i18next";
import type { Session } from "@supabase/supabase-js";
import { ErrorState } from "@/components/error-state";
import { clearBiometricCredentials } from "@/lib/biometrics";
import { clearQueryCache } from "@/lib/query-cache";
import { clearLocalSession, supabase } from "@/lib/supabase";
import { usePreferences } from "./preferences-context";

type AuthContextValue = {
  session: Session | null;
  isLoading: boolean;
  signInWithSession: (accessToken: string, refreshToken: string) => Promise<string | null>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren): React.ReactElement {
  const { t } = useTranslation();
  const { resetTenantPreferences } = usePreferences();
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [cleanupFailed, setCleanupFailed] = useState(false);
  const signingOut = useRef(false);
  const activeUserId = useRef<string | null>(null);

  const signOut = useCallback(async (): Promise<void> => {
    if (signingOut.current) return;
    signingOut.current = true;
    setIsLoading(true);
    setSession(null);
    activeUserId.current = null;
    try {
      // Supabase may return early without clearing storage when offline.
      // Remote revocation is best effort, local cleanup is mandatory.
      try {
        await supabase.auth.signOut({ scope: "local" });
      } catch {
        // Continue with explicit local cleanup below.
      }
      await clearLocalSession();
      await clearBiometricCredentials();
      clearQueryCache();
      await resetTenantPreferences();
      setCleanupFailed(false);
    } catch {
      setCleanupFailed(true);
      // The navigator normally hides this, but cannot mount during a storage failure.
      void SplashScreen.hideAsync();
    } finally {
      signingOut.current = false;
      setIsLoading(false);
    }
  }, [resetTenantPreferences]);

  useEffect(() => {
    let mounted = true;
    async function bootstrap(): Promise<void> {
      try {
        await clearBiometricCredentials();
        const { data, error } = await supabase.auth.getSession();
        if (!mounted) return;
        if (error) {
          await signOut();
          return;
        }
        activeUserId.current = data.session?.user.id ?? null;
        setSession(data.session);
        setIsLoading(false);
      } catch {
        if (mounted) await signOut();
      }
    }
    void bootstrap();

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted || signingOut.current || event === "INITIAL_SESSION") return;
      if (event === "TOKEN_REFRESHED" && !nextSession) return;
      const nextUserId = nextSession?.user.id ?? null;
      if (!nextSession || (activeUserId.current && nextUserId && activeUserId.current !== nextUserId)) {
        clearQueryCache();
      }
      activeUserId.current = nextUserId;
      setSession(nextSession);
    });

    function updateRefresh(state: string): void {
      if (state === "active") {
        void supabase.auth.startAutoRefresh();
      } else {
        void supabase.auth.stopAutoRefresh();
      }
    }
    updateRefresh(AppState.currentState);
    const subscription = AppState.addEventListener("change", updateRefresh);
    return () => {
      mounted = false;
      subscription.remove();
      listener.subscription.unsubscribe();
      void supabase.auth.stopAutoRefresh();
    };
  }, [signOut]);

  const signInWithSession = useCallback(async (accessToken: string, refreshToken: string) => {
    if (signingOut.current || cleanupFailed) return t("auth.signInFailed");
    try {
      // A password change renews the same account's session.
      if (!session) {
        clearQueryCache();
        await resetTenantPreferences();
      }
      const { data, error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken
      });
      if (error || !data.session) return t("auth.signInFailed");
      return null;
    } catch {
      return t("auth.signInFailed");
    }
  }, [cleanupFailed, resetTenantPreferences, session, t]);

  const value = useMemo<AuthContextValue>(
    () => ({ session, isLoading, signInWithSession, signOut }),
    [session, isLoading, signInWithSession, signOut]
  );

  if (cleanupFailed) {
    return <ErrorState error={t("auth.signOutFailed")} onRetry={() => { void signOut(); }} />;
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
