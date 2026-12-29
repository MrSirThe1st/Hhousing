import { useEffect, useRef, useState } from "react";
import { Stack, useGlobalSearchParams, useRouter, useSegments } from "expo-router";
import { Text, TextInput } from "react-native";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { SafeAreaProvider } from "react-native-safe-area-context";
import "@/i18n";
import { AuthProvider, useAuth } from "@/contexts/auth-context";
import { BiometricLockProvider } from "@/contexts/biometric-lock-context";
import { AmountPrivacyProvider } from "@/contexts/amount-privacy-context";
import {
  applyNativeColorScheme,
  PreferencesProvider,
  usePreferences
} from "@/contexts/preferences-context";
import { BiometricLockScreen } from "@/components/biometric-lock-screen";
import { BlockingLoadingScreen } from "@/components/universal-loading-state";
import { getWithAuth } from "@/lib/api-client";
import { subscribeAccountDeletionChanged } from "@/lib/account-deletion-gate";
import { invitationToken } from "@/lib/invitation";
import { maxFontSizeMultiplier, useTheme } from "@/theme";

void SplashScreen.preventAutoHideAsync();
// Do not call SplashScreen.setOptions here. On iOS 26 + New Architecture, an
// NSException from a void TurboModule is rethrown on a dispatch queue and
// aborts the process before the first screen (TestFlight SIGABRT).

const TextWithDefaults = Text as typeof Text & {
  defaultProps?: { maxFontSizeMultiplier?: number };
};
const TextInputWithDefaults = TextInput as typeof TextInput & {
  defaultProps?: { maxFontSizeMultiplier?: number };
};
TextWithDefaults.defaultProps = {
  ...(TextWithDefaults.defaultProps ?? {}),
  maxFontSizeMultiplier
};
TextInputWithDefaults.defaultProps = {
  ...(TextInputWithDefaults.defaultProps ?? {}),
  maxFontSizeMultiplier
};

/**
 * Single source of truth for where the user should be.
 * No intermediate “gate ready” flags — those caused login/home/loader to fight.
 */
function RootNavigator(): React.ReactElement {
  const { session, isLoading, signOut } = useAuth();
  const { languageSelected, biometricPromptShown, isReady } = usePreferences();
  const segments = useSegments();
  const router = useRouter();

  const group = segments[0];
  const leaf = segments[1];
  const { token } = useGlobalSearchParams();
  const isInvitation = group === "(auth)" && (leaf === "invite" || leaf === "accept-invite");
  const pendingInvite = useRef<string | null>(null);
  const isAuthRoute = group === "(auth)";
  const isOnboardingRoute = group === "(onboarding)";
  const isDeleteAccountRoute =
    group === "(tabs)" && leaf === "account" && segments[2] === "delete-account";

  const sessionUserId = session?.user?.id ?? null;
  const [pendingDeletion, setPendingDeletion] = useState(false);
  const pendingDeletionRef = useRef(false);

  useEffect(() => {
    // Keep the native splash up until prefs + auth are ready and the color
    // scheme matches the in-app theme (light by default).
    if (!isReady || isLoading) {
      return;
    }
    void SplashScreen.hideAsync();
  }, [isReady, isLoading]);

  // Soft deletion check — only redirects when true; never blanks the UI.
  useEffect(() => {
    let cancelled = false;

    async function checkDeletion(): Promise<void> {
      if (!sessionUserId) {
        if (!cancelled && pendingDeletionRef.current) {
          pendingDeletionRef.current = false;
          setPendingDeletion(false);
        }
        return;
      }

      const result = await getWithAuth<{
        deletion: { accountStatus: string };
      }>("/api/mobile/auth/delete-account");

      if (cancelled) {
        return;
      }

      if (!result.success && result.code === "FORBIDDEN") {
        await signOut();
        return;
      }

      const next = result.success
        ? result.data.deletion.accountStatus === "pending_deletion"
        : result.code === "ACCOUNT_PENDING_DELETION";

      if (next !== pendingDeletionRef.current) {
        pendingDeletionRef.current = next;
        setPendingDeletion(next);

      }
    }

    void checkDeletion();
    const unsubscribe = subscribeAccountDeletionChanged(() => {
      void checkDeletion();
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [sessionUserId, signOut]);

  // Imperative replace avoids stacked Redirect + Modal races.
  useEffect(() => {
    if (isLoading) {
      return;
    }

    if (!languageSelected) {
      if (isInvitation) pendingInvite.current = invitationToken(token);
      if (!(isOnboardingRoute && leaf === "language")) {
        router.replace("/(onboarding)/language");
      }
      return;
    }

    if (pendingDeletion) pendingInvite.current = null;
    if (!pendingDeletion && pendingInvite.current) {
      const savedToken = pendingInvite.current;
      pendingInvite.current = null;
      router.replace({ pathname: "/(auth)/accept-invite", params: { token: savedToken } });
      return;
    }
    if (isInvitation && !pendingDeletion) return;

    if (!sessionUserId) {
      if (!isAuthRoute) {
        router.replace("/(auth)/login");
      }
      return;
    }

    if (pendingDeletion) {
      if (!isDeleteAccountRoute) {
        router.replace("/(tabs)/account/delete-account");
      }
      return;
    }

    if (!biometricPromptShown) {
      if (!(isOnboardingRoute && leaf === "biometric")) {
        router.replace("/(onboarding)/biometric");
      }
      return;
    }

    if (isAuthRoute || isOnboardingRoute) {
      router.replace("/(tabs)");
    }
  }, [
    isLoading,
    languageSelected,
    sessionUserId,
    pendingDeletion,
    biometricPromptShown,
    isInvitation,
    token,
    isAuthRoute,
    isOnboardingRoute,
    isDeleteAccountRoute,
    leaf,
    router
  ]);

  if (isLoading) {
    return <BlockingLoadingScreen />;
  }

  // While logged-in routing settles, show one blocker — never login+home together.
  if (sessionUserId && !isInvitation && !pendingDeletion && !biometricPromptShown && !(isOnboardingRoute && leaf === "biometric")) {
    return <BlockingLoadingScreen />;
  }

  if (sessionUserId && !isInvitation && biometricPromptShown && !pendingDeletion && (isAuthRoute || isOnboardingRoute)) {
    return <BlockingLoadingScreen />;
  }

  if (!sessionUserId && !isAuthRoute && languageSelected) {
    return <BlockingLoadingScreen />;
  }

  return (
    <Stack
      key={sessionUserId ?? "guest"}
      screenOptions={{
        headerShown: false,
        gestureEnabled: true,
        animation: "slide_from_right",
        fullScreenGestureEnabled: true
      }}
    >
      <Stack.Screen name="(tabs)" options={{ gestureEnabled: false }} />
      <Stack.Screen name="(onboarding)" options={{ gestureEnabled: false }} />
      <Stack.Screen name="maintenance" />
      <Stack.Screen name="services" />
      <Stack.Screen name="payment-detail" />
      <Stack.Screen name="payment-success" />
      <Stack.Screen name="payment-failed" />
    </Stack>
  );
}

function ThemedApp(): React.ReactElement {
  const { isReady, themeMode } = usePreferences();
  const { colors } = useTheme();

  useEffect(() => {
    if (!isReady) {
      return;
    }
    applyNativeColorScheme(themeMode);
  }, [isReady, themeMode]);

  if (!isReady) {
    return <BlockingLoadingScreen />;
  }

  return (
    <>
      <StatusBar style={colors.statusBarStyle === "light" ? "light" : "dark"} />
      <AuthProvider>
        <BiometricLockProvider>
          <AmountPrivacyProvider>
            <RootNavigator />
            <BiometricLockScreen />
          </AmountPrivacyProvider>
        </BiometricLockProvider>
      </AuthProvider>
    </>
  );
}

export default function RootLayout(): React.ReactElement {
  return (
    <SafeAreaProvider>
      <PreferencesProvider>
        <ThemedApp />
      </PreferencesProvider>
    </SafeAreaProvider>
  );
}
