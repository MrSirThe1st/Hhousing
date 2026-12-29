import { FormInput, KeyboardForm } from "@/components/keyboard-form";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Keyboard,
  StyleSheet,
  Text,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import type { Tenant } from "@/lib/domain-types";
import type { ApiResult } from "@/lib/api-client";
import type { LeaseWithTenantView } from "@/lib/api-contracts-types";
import { getWithAuth, patchWithAuth } from "@/lib/api-client";
import { cachedGetWithAuth, invalidateQueryCache } from "@/lib/query-cache";
import { useCachedScreenData } from "@/hooks/use-cached-screen-data";
import { ScreenLoader } from "@/components/universal-loading-state";
import { PageHeader } from "@/components/page-header";
import { AppButton } from "@/components/app-button";
import { goBackOrHome } from "@/lib/navigation";
import { useAuth } from "@/contexts/auth-context";
import { ErrorState } from "@/components/error-state";
import {
  extractDrcNationalNumber,
  formatDrcNationalDisplay,
  nationalFromStoredPhone,
  toDrcE164,
  validateDrcPhoneInput
} from "@/lib/phone-input";
import { fontWeight, fontSize, useTheme } from "@/theme";
import type { ThemeColors } from "@/theme";

type ProfileOutput = { tenant: Tenant };
type LeaseOutput = { lease: LeaseWithTenantView | null };

export default function EditProfileScreen(): React.ReactElement {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { session, isLoading: isAuthLoading } = useAuth();
  const userId = session?.user.id ?? "";
  const hydrated = useRef(false);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsappOptIn, setWhatsappOptIn] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const loadProfile = useCallback(async ({ force }: { force: boolean }) => {
    const [profileResult, leaseResult] = await Promise.all([
      cachedGetWithAuth(userId, "/api/mobile/profile", () => getWithAuth<ProfileOutput>("/api/mobile/profile"), force),
      cachedGetWithAuth(userId, "/api/mobile/lease", () => getWithAuth<LeaseOutput>("/api/mobile/lease"), force)
    ]);

    if (profileResult.success) {
      return { ok: true as const, data: profileResult.data.tenant };
    }

    const profileUnavailable = profileResult.code === "NOT_FOUND" || (profileResult.code === "INTERNAL_ERROR" && profileResult.error.includes("404"));
    if (profileUnavailable && leaseResult.success && leaseResult.data.lease) {
      const lease = leaseResult.data.lease;
      const derivedTenant: Tenant = {
        id: lease.tenantId,
        organizationId: lease.organizationId,
        fullName: lease.tenantFullName ?? "",
        email: lease.tenantEmail ?? session?.user.email ?? "",
        phone: ""
      };
      return { ok: true as const, data: derivedTenant };
    }

    return {
      ok: false as const,
      code: profileResult.code,
      offline: profileResult.code === "NETWORK_ERROR" || (!leaseResult.success && leaseResult.code === "NETWORK_ERROR"),
      error: profileResult.error
    };
  }, [session?.user.email, userId]);

  const {
    data: tenant,
    hasData,
    isLoading,
    error,
    isOffline,
    reload
  } = useCachedScreenData<Tenant>({
    resource: "edit-profile",
    enabled: Boolean(userId) && !isAuthLoading,
    loader: loadProfile
  });

  useEffect(() => {
    if (!tenant || hydrated.current) {
      return;
    }
    setFullName(tenant.fullName ?? "");
    setPhone(nationalFromStoredPhone(tenant.phone));
    setWhatsappOptIn(Boolean(tenant.whatsappOptIn));
    hydrated.current = true;
  }, [tenant]);

  const handleSave = useCallback(async (): Promise<void> => {
    Keyboard.dismiss();
    if (!fullName.trim()) {
      Alert.alert(t("common.error"), t("account.fullNameRequired"));
      return;
    }

    const phoneError = validateDrcPhoneInput(phone);
    if (phoneError) {
      Alert.alert(t("common.error"), phoneError);
      return;
    }

    setIsSaving(true);
    const result: ApiResult<ProfileOutput> = await patchWithAuth<ProfileOutput>("/api/mobile/profile", {
      fullName: fullName.trim(),
      phone: toDrcE164(phone),
      whatsappOptIn
    });
    setIsSaving(false);

    if (!result.success) {
      const profileUnavailable = result.code === "NOT_FOUND" || (result.code === "INTERNAL_ERROR" && result.error.includes("404"));
      if (profileUnavailable) {
        Alert.alert(t("account.profileUnavailableTitle"), t("account.profileUnavailableBody"));
      } else {
        Alert.alert(t("common.error"), result.error);
      }
    } else {
      if (session?.user.id) {
        invalidateQueryCache(session.user.id);
      }
      goBackOrHome();
    }
  }, [fullName, phone, session?.user.id, whatsappOptIn, t]);

  if (isLoading || isAuthLoading) {
    return (
      <SafeAreaView style={styles.root} edges={["top"]}>
        <PageHeader title={t("account.profile")} onBack={goBackOrHome} />
        <ScreenLoader />
      </SafeAreaView>
    );
  }

  if ((error && !hasData) || !tenant) {
    return (
      <SafeAreaView style={styles.root}>
        <PageHeader title={t("account.profile")} onBack={goBackOrHome} />
        <View style={styles.loadingWrap}>
          <ErrorState
            offline={isOffline}
            error={error ?? t("account.profileNotFound")}
            onRetry={() => { void reload(); }}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <PageHeader title={t("account.profile")} onBack={goBackOrHome} />

      <KeyboardForm showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.field}>
          <Text style={styles.label}>{t("account.fullName")}</Text>
          <View style={styles.inputWrap}>
            <Ionicons name="person-outline" size={16} color={colors.textMuted} />
            <FormInput
              accessibilityLabel={t("account.fullName")}
              value={fullName}
              onChangeText={setFullName}
              style={styles.input}
              autoCapitalize="words"
              autoCorrect={false}
              placeholder={t("account.fullNamePlaceholder")}
              placeholderTextColor={colors.textFaint}
              maxFontSizeMultiplier={1.15}
            />
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>{t("account.phone")}</Text>
          <View style={styles.inputWrap}>
            <Ionicons name="call-outline" size={16} color={colors.textMuted} />
            <Text style={styles.prefix}>+243</Text>
            <FormInput
              accessibilityLabel={t("account.phone")}
              value={formatDrcNationalDisplay(phone)}
              onChangeText={(nextValue) => setPhone(extractDrcNationalNumber(nextValue))}
              style={styles.input}
              keyboardType="phone-pad"
              autoCorrect={false}
              placeholder="990 000 000"
              placeholderTextColor={colors.textFaint}
              maxLength={11}
              maxFontSizeMultiplier={1.15}
            />
          </View>
          <Text style={styles.hint}>{t("account.phoneHint")}</Text>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>{t("account.emailReadonly")}</Text>
          <View style={[styles.inputWrap, styles.readonlyField]}>
            <Ionicons name="mail-outline" size={16} color={colors.iconMuted} />
            <Text style={styles.readonlyValue} numberOfLines={1} ellipsizeMode="tail">
              {tenant.email ?? "—"}
            </Text>
          </View>
        </View>

        <View style={styles.footerActions}>
          <AppButton
            label={t("account.saveChanges")}
            pending={isSaving}
            onPress={() => { void handleSave(); }}
          />
          <AppButton
            variant="secondary"
            label={t("common.cancel")}
            onPress={goBackOrHome}
          />
        </View>
      </KeyboardForm>
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.backgroundAlt
    },
    loadingWrap: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 20
    },
    topBar: {
      minHeight: 48,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
      paddingHorizontal: 12,
      justifyContent: "center"
    },
    backBtn: {
      width: 40,
      height: 40,
      alignItems: "center",
      justifyContent: "center"
    },
    content: {
      flexGrow: 1,
      paddingHorizontal: 20,
      paddingTop: 16,
      paddingBottom: 20,
      gap: 12
    },
    notice: {
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: 14,
      gap: 10
    },
    errorText: { color: colors.danger, fontSize: fontSize.secondary },
    retryBtn: {
      alignSelf: "flex-start",
      borderRadius: 8,
      backgroundColor: colors.brand,
      paddingHorizontal: 12,
      paddingVertical: 8
    },
    retryBtnText: { color: colors.onBrand, fontWeight: "600", fontSize: fontSize.secondary },
    field: { gap: 6 },
    label: {
      fontSize: fontSize.caption,
      fontWeight: fontWeight.semibold,
      color: colors.textMuted,
      textTransform: "uppercase"
    },
    inputWrap: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      borderWidth: 1,
      borderColor: colors.inputBorder,
      borderRadius: 10,
      backgroundColor: colors.inputBg,
      minHeight: 44,
      paddingHorizontal: 10
    },
    prefix: {
      color: colors.text,
      fontSize: fontSize.body,
      fontWeight: fontWeight.semibold
    },
    input: {
      flex: 1,
      fontSize: fontSize.body,
      color: colors.text,
      paddingVertical: 0,
      fontWeight: fontWeight.regular
    },
    hint: {
      color: colors.textFaint,
      fontSize: fontSize.caption
    },
    readonlyField: {
      backgroundColor: colors.readonlyBg
    },
    readonlyValue: {
      flex: 1,
      fontSize: fontSize.body,
      color: colors.textFaint,
      fontWeight: fontWeight.regular
    },
    footerActions: {
      marginTop: "auto",
      borderTopWidth: 1,
      borderTopColor: colors.borderStrong,
      paddingHorizontal: 20,
      paddingVertical: 12,
      gap: 8,
      backgroundColor: colors.backgroundAlt
    }
  });
}
