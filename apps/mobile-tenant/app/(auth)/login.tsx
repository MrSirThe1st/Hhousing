import { useState } from "react";
import { Stack, useRouter } from "expo-router";
import { Keyboard, Linking, View } from "react-native";
import { useTranslation } from "react-i18next";
import { AuthField, AuthScreen, FormAction, FormText } from "@/components/auth-form";
import { useAuth } from "@/contexts/auth-context";
import { postWithoutAuth } from "@/lib/api-client";
import { env } from "@/lib/env";
import {
  extractDrcNationalNumber,
  formatDrcNationalDisplay,
  toDrcE164,
  validateDrcPhoneInput
} from "@/lib/phone-input";
type PhonePasswordLoginOutput = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  tenantId: string;
  organizationId: string;
};

export default function LoginScreen(): React.ReactElement {
  const { t } = useTranslation();
  const router = useRouter();
  const { signInWithSession } = useAuth();
  const [phoneNational, setPhoneNational] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmitPasswordLogin = phoneNational.length > 0 && password.length > 0;

  function handleOpenMarketplace(): void {
    const url = `${env.apiBaseUrl}/marketplace`;
    Keyboard.dismiss();
    void Linking.openURL(url).catch(() => setError(t("errors.genericBody")));
  }

  function handlePhoneChange(nextValue: string): void {
    setError(null);
    setPhoneNational(extractDrcNationalNumber(nextValue));
  }

  async function handleLogin(): Promise<void> {
    if (isSubmitting || !canSubmitPasswordLogin) {
      return;
    }

    Keyboard.dismiss();
    const phoneError = validateDrcPhoneInput(phoneNational);
    if (phoneError) {
      setError(phoneError);
      return;
    }

    if (password.length < 8) {
      setError(t("auth.passwordTooShort"));
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const result = await postWithoutAuth<PhonePasswordLoginOutput>("/api/mobile/auth/login", {
        phone: toDrcE164(phoneNational),
        password
      });
      if (!result.success) {
        setError(result.error);
      } else {
        const signInError = await signInWithSession(result.data.accessToken, result.data.refreshToken);
        if (!signInError) {
          setPassword("");
          return;
        }
        setError(t("auth.signInFailed"));
      }
    } catch {
      setError(t("auth.signInFailed"));
    }
    setIsSubmitting(false);
  }

  return (
    <>
      <Stack.Screen options={{ title: t("auth.loginTitle"), headerShown: false }} />
      <AuthScreen title={t("auth.welcomeBack")}>
        <AuthField
          kind="phone"
          label={t("auth.phoneLabel")}
          hint={t("auth.phoneHint")}
          value={formatDrcNationalDisplay(phoneNational)}
          onChangeText={handlePhoneChange}
          editable={!isSubmitting}
        />
        <AuthField
          kind="current-password"
          label={t("auth.passwordLabel")}
          value={password}
          onChangeText={value => { setPassword(value); setError(null); }}
          editable={!isSubmitting}
          returnKeyType="go"
          onSubmitEditing={handleLogin}
        />
        {error && <FormText error>{error}</FormText>}
        <View>
          <FormAction label={t("auth.signIn")} onPress={handleLogin} disabled={!canSubmitPasswordLogin} busy={isSubmitting} />
          <FormAction
            secondary
            label={t("auth.forgotPassword")}
            disabled={isSubmitting}
            onPress={() => { Keyboard.dismiss(); router.push("/(auth)/forgot-password"); }}
          />
        </View>
        <FormText>{t("auth.noAccount")} {t("auth.inviteHint")}</FormText>
        <View>
          <FormText>{t("auth.marketplacePrompt")}</FormText>
          <FormAction label={t("auth.marketplaceLink")} secondary onPress={handleOpenMarketplace} disabled={isSubmitting} />
        </View>
      </AuthScreen>
    </>
  );
}
