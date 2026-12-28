import { useState } from "react";
import { Stack, useRouter } from "expo-router";
import { Keyboard, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { AuthField, AuthScreen, FormAction, FormText } from "@/components/auth-form";
import { usePreferences } from "@/contexts/preferences-context";
import { useTheme } from "@/theme";
import { postWithoutAuth } from "@/lib/api-client";
import {
  extractDrcNationalNumber,
  formatDrcNationalDisplay,
  toDrcE164,
  validateDrcPhoneInput
} from "@/lib/phone-input";
type Mode = "phone" | "email";

type ForgotPasswordOutput = {
  message: string;
};

export default function ForgotPasswordScreen(): React.ReactElement {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { language } = usePreferences();
  const [mode, setMode] = useState<Mode>("phone");
  const [phoneNational, setPhoneNational] = useState("");
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function handleSubmit(): Promise<void> {
    if (isSubmitting) return;
    Keyboard.dismiss();
    setError(null);

    if (mode === "phone") {
      const phoneError = validateDrcPhoneInput(phoneNational);
      if (phoneError) {
        setError(phoneError);
        return;
      }
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError(t("auth.forgotInvalidEmail"));
      return;
    }

    setIsSubmitting(true);
    try {
      const body =
        mode === "phone"
          ? { phone: toDrcE164(phoneNational) }
          : { email: email.trim().toLowerCase() };

      const result = await postWithoutAuth<ForgotPasswordOutput>(
        `/api/mobile/auth/forgot-password?lang=${language}`,
        body
      );

      if (!result.success) {
        setError(result.error);
        return;
      }

      setSent(true);
    } catch {
      setError(t("errors.genericBody"));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: t("auth.forgotTitle"), headerShown: false }} />
      <AuthScreen title={t(sent ? "auth.forgotSentTitle" : "auth.forgotTitle")}>
        {sent ? (
          <>
            <Ionicons name="mail-open-outline" size={36} color={colors.brand} style={{ alignSelf: "center" }} />
            <FormText>{t("auth.forgotSentBody")}</FormText>
          </>
        ) : (
          <>
            <FormText>{t("auth.forgotSubtitle")}</FormText>
            {mode === "phone" ? (
              <AuthField
                key="phone"
                kind="phone"
                label={t("auth.phoneLabel")}
                hint={t("auth.phoneHint")}
                value={formatDrcNationalDisplay(phoneNational)}
                editable={!isSubmitting}
                onChangeText={value => { setError(null); setPhoneNational(extractDrcNationalNumber(value)); }}
              />
            ) : (
              <AuthField
                key="email"
                kind="email"
                label={t("auth.emailLabel")}
                value={email}
                editable={!isSubmitting}
                onChangeText={value => { setError(null); setEmail(value); }}
                returnKeyType="send"
                onSubmitEditing={handleSubmit}
              />
            )}
            {error && <FormText error>{error}</FormText>}
            <View>
              <FormAction label={t("auth.forgotSubmit")} onPress={handleSubmit} busy={isSubmitting} />
              <FormAction
                secondary
                label={t(mode === "phone" ? "auth.forgotUseEmail" : "auth.forgotUsePhone")}
                disabled={isSubmitting}
                onPress={() => {
                  Keyboard.dismiss();
                  setError(null);
                  setMode(prev => prev === "phone" ? "email" : "phone");
                }}
              />
            </View>
          </>
        )}
        <FormText>{t("auth.forgotNoEmailAccess")}</FormText>
        <FormAction
          label={t("auth.backToLogin")}
          secondary={!sent}
          disabled={isSubmitting}
          onPress={() => {
            Keyboard.dismiss();
            if (router.canGoBack()) router.back();
            else router.replace("/(auth)/login");
          }}
        />
      </AuthScreen>
    </>
  );
}
