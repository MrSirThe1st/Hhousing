import { useMemo, useState } from "react";
import { Stack, useRouter } from "expo-router";
import {
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { FullScreenLoadingOverlay } from "@/components/universal-loading-state";
import { useAuth } from "@/contexts/auth-context";
import { postWithoutAuth } from "@/lib/api-client";
import { env } from "@/lib/env";
import {
  extractDrcNationalNumber,
  formatDrcNationalDisplay,
  toDrcE164,
  validateDrcPhoneInput
} from "@/lib/phone-input";
import { fontSize, fontWeight, useTheme } from "@/theme";
import type { ThemeColors } from "@/theme";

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
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [phoneNational, setPhoneNational] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmitPasswordLogin = phoneNational.length > 0 && password.length > 0;

  function handleOpenMarketplace(): void {
    const url = `${env.apiBaseUrl}/marketplace`;
    void Linking.openURL(url).catch((err) => {
      console.error("Failed to open marketplace URL:", err);
    });
  }

  function handlePhoneChange(nextValue: string): void {
    setPhoneNational(extractDrcNationalNumber(nextValue));
  }

  async function handleLogin(): Promise<void> {
    if (!canSubmitPasswordLogin) {
      return;
    }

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
      <SafeAreaView style={styles.safeRoot}>
        <View style={styles.root}>
          <View style={styles.welcomeBlock}>
            <Image
              source={require("../../assets/door_logo.png")}
              style={styles.logo}
              resizeMode="contain"
            />
            <Text style={styles.welcomeBack}>{t("auth.welcomeBack")}</Text>
          </View>

          <View style={styles.form}>
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>{t("auth.phoneLabel")}</Text>
              <View style={styles.inputWrap}>
                <Ionicons name="call-outline" size={18} color={colors.iconMuted} />
                <Text style={styles.prefix}>+243</Text>
                <TextInput
                  value={formatDrcNationalDisplay(phoneNational)}
                  onChangeText={handlePhoneChange}
                  keyboardType="phone-pad"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.input}
                  placeholder="990 000 000"
                  placeholderTextColor={colors.textFaint}
                  maxLength={11}
                />
              </View>
              <Text style={styles.hint}>{t("auth.phoneHint")}</Text>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>{t("auth.passwordLabel")}</Text>
              <View style={styles.inputWrap}>
                <Ionicons name="lock-closed-outline" size={18} color={colors.iconMuted} />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.input}
                  placeholder={t("auth.passwordPlaceholder")}
                  placeholderTextColor={colors.textFaint}
                />
                <Pressable onPress={() => setShowPassword((value) => !value)} hitSlop={8}>
                  <Ionicons
                    name={showPassword ? "eye-off-outline" : "eye-outline"}
                    size={18}
                    color={colors.iconMuted}
                  />
                </Pressable>
              </View>
              <Pressable
                onPress={() => {
                  router.push("/(auth)/forgot-password");
                }}
                style={styles.forgotWrap}
                disabled={isSubmitting}
              >
                <Text style={styles.forgotText}>{t("auth.forgotPassword")}</Text>
              </Pressable>
            </View>

            {error ? <Text style={styles.error}>{error}</Text> : null}

            <View style={styles.actions}>
              <Pressable
                style={[
                  styles.button,
                  !canSubmitPasswordLogin || isSubmitting ? styles.buttonDisabled : null
                ]}
                onPress={() => {
                  void handleLogin();
                }}
                disabled={!canSubmitPasswordLogin || isSubmitting}
              >
                <Text style={styles.buttonText}>{t("auth.signIn")}</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.marketplaceWrap}>
            <Text style={styles.marketplaceText}>{t("auth.marketplacePrompt")}</Text>
            <Pressable
              onPress={handleOpenMarketplace}
              style={styles.marketplacePressable}
              disabled={isSubmitting}
            >
              <Text style={styles.marketplaceLink}>{t("auth.marketplaceLink")}</Text>
              <Ionicons name="open-outline" size={14} color={colors.brand} />
            </Pressable>
          </View>

          <View style={styles.footerWrap}>
            <Text style={styles.footerText}>{t("auth.noAccount")}</Text>
            <Text style={styles.footerLink}>{t("auth.inviteHint")}</Text>
          </View>
        </View>
      </SafeAreaView>
      <FullScreenLoadingOverlay visible={isSubmitting} />
    </>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    safeRoot: {
      flex: 1,
      backgroundColor: colors.backgroundAlt
    },
    root: {
      flex: 1,
      backgroundColor: colors.backgroundAlt,
      paddingHorizontal: 20,
      paddingTop: 28,
      gap: 28
    },
    welcomeBlock: {
      gap: 8,
      alignItems: "center"
    },
    logo: {
      width: 36,
      height: 54
    },
    welcomeBack: {
      color: colors.text,
      fontSize: fontSize.title,
      fontWeight: fontWeight.semibold,
      textAlign: "center"
    },
    form: {
      gap: 16,
      flexGrow: 1,
      justifyContent: "center"
    },
    fieldGroup: {
      gap: 6
    },
    label: {
      fontSize: fontSize.secondary,
      color: colors.textMuted,
      fontWeight: fontWeight.semibold
    },
    inputWrap: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      borderWidth: 1,
      borderColor: colors.inputBorder,
      borderRadius: 10,
      backgroundColor: colors.inputBg,
      paddingHorizontal: 12,
      minHeight: 52
    },
    prefix: {
      color: colors.text,
      fontSize: fontSize.body,
      fontWeight: fontWeight.bold
    },
    input: {
      flex: 1,
      paddingVertical: 0,
      fontSize: fontSize.body,
      color: colors.text,
      backgroundColor: "transparent"
    },
    hint: {
      color: colors.textFaint,
      fontSize: fontSize.caption,
      marginTop: 2,
      textAlign: "center"
    },
    forgotWrap: {
      alignSelf: "center",
      paddingTop: 4
    },
    forgotText: {
      color: colors.brand,
      fontSize: fontSize.secondary,
      fontWeight: fontWeight.semibold,
      textAlign: "center"
    },
    error: {
      color: colors.danger,
      fontSize: fontSize.secondary
    },
    actions: {
      gap: 10,
      marginTop: 4
    },
    button: {
      borderRadius: 10,
      minHeight: 48,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.brand
    },
    buttonDisabled: {
      opacity: 0.45
    },
    buttonText: {
      color: colors.onBrand,
      fontSize: fontSize.body,
      fontWeight: fontWeight.semibold
    },
    footerWrap: {
      alignItems: "center",
      gap: 2
    },
    footerText: {
      color: colors.textMuted,
      fontSize: fontSize.secondary
    },
    footerLink: {
      color: colors.brand,
      fontSize: fontSize.secondary,
      fontWeight: fontWeight.semibold,
      textAlign: "center"
    },
    marketplaceWrap: {
      alignItems: "center",
      gap: 4
    },
    marketplaceText: {
      color: colors.textMuted,
      fontSize: fontSize.secondary
    },
    marketplacePressable: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4
    },
    marketplaceLink: {
      color: colors.brand,
      fontSize: fontSize.secondary,
      fontWeight: fontWeight.semibold,
      textDecorationLine: "underline"
    }
  });
}
