import { useEffect, useMemo, useState } from "react";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { ScreenLoader } from "@/components/universal-loading-state";
import { getWithoutAuth } from "@/lib/api-client";
import { useAuth } from "@/contexts/auth-context";
import { activationUrl, invitationToken } from "@/lib/invitation";
import { env } from "@/lib/env";
import { fontWeight, fontSize, useTheme } from "@/theme";
import type { ThemeColors } from "@/theme";

type InvitationValidateData = {
  invitation: {
    tenantFullName: string;
  };
};

export default function AcceptInviteScreen(): React.ReactElement {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ token?: string }>();
  const token = invitationToken(params.token);
  const router = useRouter();
  const { session } = useAuth();
  const [retry, setRetry] = useState(0);
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tenantFullName, setTenantFullName] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setError(null);
    setTenantFullName(null);
    async function loadInvitation(): Promise<void> {
      if (!token) {
        setError(t("auth.invalidLink"));
        setIsLoading(false);
        return;
      }

      const result = await getWithoutAuth<InvitationValidateData>(
        `/api/mobile/invitations/validate?token=${encodeURIComponent(token)}`
      );

      if (cancelled) return;
      if (!result.success) {
        setError(result.error);
        setIsLoading(false);
        return;
      }

      setTenantFullName(result.data.invitation.tenantFullName);
      setIsLoading(false);
    }

    void loadInvitation();
    return () => { cancelled = true; };
  }, [t, token, retry]);

  function openWebActivation(): void {
    if (!token) return;
    void Linking.openURL(activationUrl(env.apiBaseUrl, token)).catch(() => setError(t("common.error")));
  }

  return (
    <>
      <Stack.Screen options={{ title: t("auth.inviteTitle"), headerShown: false }} />
      <View style={styles.root}>
        {isLoading ? (
          <ScreenLoader />
        ) : (
          <View style={styles.content}>
            {error ? (
              <View style={styles.card}>
                <Text style={styles.title}>{t("common.error")}</Text>
                <Text style={styles.body}>{error}</Text>
                {token ? (
                  <Pressable style={styles.button} onPress={() => setRetry((value) => value + 1)}>
                    <Text style={styles.buttonText}>{t("common.retry")}</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <View style={styles.card}>
                <Text style={styles.title}>
                  {tenantFullName
                    ? t("auth.welcomeNamed", { name: tenantFullName })
                    : t("auth.welcome")}
                </Text>
                <Text style={styles.body}>{t("auth.inviteBody")}</Text>
                <Pressable style={styles.button} onPress={openWebActivation}>
                  <Text style={styles.buttonText}>{t("auth.openActivation")}</Text>
                </Pressable>
              </View>
            )}
            <Pressable accessibilityRole="button" style={styles.button}
              onPress={() => router.replace(session ? "/(tabs)" : "/(auth)/login")}>
              <Text style={styles.buttonText}>{t(session ? "tabs.home" : "auth.backToLogin")}</Text>
            </Pressable>
          </View>
        )}
      </View>
    </>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.backgroundAlt
    },
    content: {
      flex: 1,
      justifyContent: "center",
      paddingHorizontal: 20
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      padding: 24,
      gap: 14
    },
    title: {
      fontSize: fontSize.emphasis,
      fontWeight: fontWeight.semibold,
      color: colors.text
    },
    body: {
      fontSize: fontSize.body,
      lineHeight: 22,
      color: colors.textMuted
    },
    button: {
      marginTop: 8,
      borderRadius: 10,
      minHeight: 52,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.brand
    },
    buttonText: {
      color: colors.onBrand,
      fontSize: fontSize.body,
      fontWeight: "700"
    }
  });
}
