import { useEffect, useState } from "react";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { Linking, View } from "react-native";
import { useTranslation } from "react-i18next";
import { AppLoader } from "@/components/universal-loading-state";
import { getWithoutAuth } from "@/lib/api-client";
import { useAuth } from "@/contexts/auth-context";
import { activationUrl, invitationToken } from "@/lib/invitation";
import { env } from "@/lib/env";
import { AuthScreen, FormAction, FormText } from "@/components/auth-form";
import { usePreferences } from "@/contexts/preferences-context";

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
  const { language } = usePreferences();
  const [opening, setOpening] = useState(false);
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

  async function openWebActivation(): Promise<void> {
    if (!token || opening) return;
    setOpening(true);
    try {
      await Linking.openURL(activationUrl(env.apiBaseUrl, token, language));
    } catch {
      setError(t("auth.activationOpenFailed"));
    } finally {
      setOpening(false);
    }
  }

  const title = isLoading || error ? t("auth.inviteTitle")
    : tenantFullName ? t("auth.welcomeNamed", { name: tenantFullName }) : t("auth.welcome");

  return (
    <>
      <Stack.Screen options={{ title: t("auth.inviteTitle"), headerShown: false }} />
      <AuthScreen title={title}>
        {isLoading ? (
          <>
            <AppLoader />
            <FormText>{t("auth.checkingInvite")}</FormText>
          </>
        ) : (
          <>
            {error ? <FormText error>{error}</FormText> : <FormText>{t("auth.inviteBody")}</FormText>}
            <View>
              {token && (
                <FormAction
                  label={error ? t("common.retry") : t("auth.openActivation")}
                  busy={opening}
                  onPress={error ? () => setRetry(value => value + 1) : openWebActivation}
                />
              )}
              <FormAction
                label={t(session ? "tabs.home" : "auth.backToLogin")}
                secondary={Boolean(token)}
                disabled={opening}
                onPress={() => router.replace(session ? "/(tabs)" : "/(auth)/login")}
              />
            </View>
          </>
        )}
      </AuthScreen>
    </>
  );
}
