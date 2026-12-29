import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { PropsWithChildren } from "react";
import { Appearance, Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import i18n from "@/i18n";
import { detectDeviceLanguage, isAppLanguage, type AppLanguage } from "@/i18n/types";

const BIOMETRIC_KEY = "hhousing.prefs.biometricEnabled";

async function readBiometricPreference(): Promise<string | null> {
  if (Platform.OS === "web") {
    return AsyncStorage.getItem(BIOMETRIC_KEY);
  }
  return SecureStore.getItemAsync(BIOMETRIC_KEY);
}

async function writeBiometricPreference(value: string): Promise<void> {
  if (Platform.OS === "web") {
    await AsyncStorage.setItem(BIOMETRIC_KEY, value);
    return;
  }
  await SecureStore.setItemAsync(BIOMETRIC_KEY, value, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY
  });
}

async function clearBiometricPreference(): Promise<void> {
  if (Platform.OS === "web") {
    await AsyncStorage.removeItem(BIOMETRIC_KEY);
    return;
  }
  await SecureStore.deleteItemAsync(BIOMETRIC_KEY);
}
const BIOMETRIC_PROMPT_SHOWN_KEY = "hhousing.prefs.biometricPromptShown";
const THEME_KEY = "hhousing.prefs.themeMode";
const LANGUAGE_KEY = "hhousing.prefs.language";
const LANGUAGE_SELECTED_KEY = "hhousing.prefs.languageSelected";
const AMOUNTS_SENSITIVE_KEY = "hhousing.prefs.amountsSensitive";

export type ThemeMode = "light" | "dark";

function iosMajorVersion(): number {
  if (Platform.OS !== "ios") {
    return 0;
  }
  return parseInt(String(Platform.Version), 10) || 0;
}

export function applyNativeColorScheme(mode: ThemeMode): void {
  // Keep splash / system chrome in sync with the in-app theme (default light),
  // instead of following the OS appearance when the app theme differs.
  // react-native-web does not implement Appearance.setColorScheme.
  if (typeof Appearance.setColorScheme !== "function") {
    return;
  }
  // iOS 26: void TurboModule NSExceptions abort TestFlight builds
  // (RCTTurboModule performVoidMethodInvocation). Skip native override there.
  if (iosMajorVersion() >= 26) {
    return;
  }
  try {
    Appearance.setColorScheme(mode);
  } catch {
    // Native throw is still fatal if it happens async; this covers sync JS errors.
  }
}

// Default to light before prefs hydrate so the splash does not stay on a dark OS theme.
applyNativeColorScheme("light");

type PreferencesContextValue = {
  isReady: boolean;
  languageSelected: boolean;
  biometricPromptShown: boolean;
  biometricEnabled: boolean;
  themeMode: ThemeMode;
  language: AppLanguage;
  amountsSensitive: boolean;
  resetTenantPreferences: () => Promise<void>;
  setBiometricEnabled: (enabled: boolean) => Promise<void>;
  markLanguageSelected: () => Promise<void>;
  markBiometricPromptShown: () => Promise<void>;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
  /** Applies language in-memory for onboarding preview (not persisted). */
  previewLanguage: (language: AppLanguage) => Promise<void>;
  setLanguage: (language: AppLanguage) => Promise<void>;
  setAmountsSensitive: (enabled: boolean) => Promise<void>;
};

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

function parseBoolean(raw: string | null, fallback: boolean): boolean {
  if (raw === "true") return true;
  if (raw === "false") return false;
  return fallback;
}

export function PreferencesProvider({ children }: PropsWithChildren): React.ReactElement {
  const [isReady, setIsReady] = useState(false);
  const [languageSelected, setLanguageSelectedState] = useState(false);
  const [biometricPromptShown, setBiometricPromptShownState] = useState(false);
  const [biometricEnabled, setBiometricEnabledState] = useState(false);
  const [themeMode, setThemeModeState] = useState<ThemeMode>("light");
  const [language, setLanguageState] = useState<AppLanguage>("fr");
  const [amountsSensitive, setAmountsSensitiveState] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function bootstrap(): Promise<void> {
      try {
        const [
          biometricRaw,
          biometricPromptRaw,
          themeRaw,
          languageRaw,
          languageSelectedRaw,
          amountsSensitiveRaw
        ] = await Promise.all([
          readBiometricPreference(),
          AsyncStorage.getItem(BIOMETRIC_PROMPT_SHOWN_KEY),
          AsyncStorage.getItem(THEME_KEY),
          AsyncStorage.getItem(LANGUAGE_KEY),
          AsyncStorage.getItem(LANGUAGE_SELECTED_KEY),
          AsyncStorage.getItem(AMOUNTS_SENSITIVE_KEY)
        ]);

        if (!mounted) {
          return;
        }

        setBiometricEnabledState(parseBoolean(biometricRaw, false));
        setAmountsSensitiveState(parseBoolean(amountsSensitiveRaw, true));

        // Only skip the post-login offer when it was explicitly dismissed/completed,
        // or biometrics are already enabled.
        setBiometricPromptShownState(
          biometricPromptRaw === "true" || biometricRaw === "true"
        );

        // Existing installs that already persisted a language skip the picker.
        setLanguageSelectedState(
          languageSelectedRaw === "true" || languageRaw !== null
        );

        if (themeRaw === "light" || themeRaw === "dark") {
          setThemeModeState(themeRaw);
          applyNativeColorScheme(themeRaw);
        } else {
          applyNativeColorScheme("light");
        }

        const nextLanguage: AppLanguage = isAppLanguage(languageRaw)
          ? languageRaw
          : detectDeviceLanguage();
        setLanguageState(nextLanguage);
        if (i18n.language !== nextLanguage) {
          await i18n.changeLanguage(nextLanguage);
        }
      } catch {
        // If storage cannot be read, protect a potentially saved session.
        if (mounted) {
          setBiometricEnabledState(true);
          setBiometricPromptShownState(true);
          setLanguageSelectedState(true);
        }
      } finally {
        if (mounted) {
          setIsReady(true);
        }
      }
    }

    void bootstrap();
    return () => {
      mounted = false;
    };
  }, []);

  const setBiometricEnabled = useCallback(async (enabled: boolean): Promise<void> => {
    await writeBiometricPreference(enabled ? "true" : "false");
    setBiometricEnabledState(enabled);
  }, []);

  const resetTenantPreferences = useCallback(async (): Promise<void> => {
    setBiometricEnabledState(false);
    setBiometricPromptShownState(false);
    setAmountsSensitiveState(true);
    await clearBiometricPreference();
    await Promise.all([BIOMETRIC_KEY, BIOMETRIC_PROMPT_SHOWN_KEY, AMOUNTS_SENSITIVE_KEY]
      .map((key) => AsyncStorage.removeItem(key)));
  }, []);

  const markLanguageSelected = useCallback(async (): Promise<void> => {
    setLanguageSelectedState(true);
    await AsyncStorage.setItem(LANGUAGE_SELECTED_KEY, "true");
  }, []);

  const markBiometricPromptShown = useCallback(async (): Promise<void> => {
    setBiometricPromptShownState(true);
    await AsyncStorage.setItem(BIOMETRIC_PROMPT_SHOWN_KEY, "true");
  }, []);

  const setThemeMode = useCallback(async (mode: ThemeMode): Promise<void> => {
    setThemeModeState(mode);
    applyNativeColorScheme(mode);
    await AsyncStorage.setItem(THEME_KEY, mode);
  }, []);

  const previewLanguage = useCallback(async (next: AppLanguage): Promise<void> => {
    setLanguageState(next);
    await i18n.changeLanguage(next);
  }, []);

  const setLanguage = useCallback(async (next: AppLanguage): Promise<void> => {
    setLanguageState(next);
    await AsyncStorage.setItem(LANGUAGE_KEY, next);
    await i18n.changeLanguage(next);
  }, []);

  const setAmountsSensitive = useCallback(async (enabled: boolean): Promise<void> => {
    setAmountsSensitiveState(enabled);
    await AsyncStorage.setItem(AMOUNTS_SENSITIVE_KEY, enabled ? "true" : "false");
  }, []);

  const value = useMemo(
    () => ({
      isReady,
      languageSelected,
      biometricPromptShown,
      biometricEnabled,
      themeMode,
      language,
      amountsSensitive,
      resetTenantPreferences,
      setBiometricEnabled,
      markLanguageSelected,
      markBiometricPromptShown,
      setThemeMode,
      previewLanguage,
      setLanguage,
      setAmountsSensitive
    }),
    [
      isReady,
      languageSelected,
      biometricPromptShown,
      biometricEnabled,
      themeMode,
      language,
      amountsSensitive,
      resetTenantPreferences,
      setBiometricEnabled,
      markLanguageSelected,
      markBiometricPromptShown,
      setThemeMode,
      previewLanguage,
      setLanguage,
      setAmountsSensitive
    ]
  );

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences(): PreferencesContextValue {
  const value = useContext(PreferencesContext);
  if (!value) {
    throw new Error("usePreferences must be used within PreferencesProvider");
  }
  return value;
}
