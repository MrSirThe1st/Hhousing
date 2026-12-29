import { useEffect, useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  Keyboard,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { PageHeader } from "@/components/page-header";
import { AppButton } from "@/components/app-button";
import { goBackOrHome } from "@/lib/navigation";
import { KeyboardForm } from "@/components/keyboard-form";
import { AuthField, FormText, FormAction } from "@/components/auth-form";
import { ScreenLoader } from "@/components/universal-loading-state";
import { useAuth } from "@/contexts/auth-context";
import { usePreferences } from "@/contexts/preferences-context";
import { postWithAuth } from "@/lib/api-client";
import {
  authenticateWithBiometrics,
  biometricFailureMessage,
  getBiometricAvailability
} from "@/lib/biometrics";
import { fontSize, fontWeight, useTheme } from "@/theme";
import type { ThemeColors } from "@/theme";

type ChangePasswordOutput = {
  message: string;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
};

export default function ChangePasswordScreen(): React.ReactElement {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { signInWithSession } = useAuth();
  const { biometricEnabled, setBiometricEnabled } = usePreferences();

  const [unlocked, setUnlocked] = useState(false);
  const [checkingGate, setCheckingGate] = useState(true);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successVisible, setSuccessVisible] = useState(false);
  const [clearedBiometrics, setClearedBiometrics] = useState(false);

  useEffect(() => {
    let mounted = true;

    async function runGate(): Promise<void> {
      const availability = await getBiometricAvailability();
      if (!mounted) {
        return;
      }

      if (availability.available && biometricEnabled) {
        const result = await authenticateWithBiometrics(t("auth.changePasswordBiometricPrompt"));
        if (!mounted) {
          return;
        }
        if (result.success) {
          setUnlocked(true);
          setCheckingGate(false);
          return;
        }
        const message = biometricFailureMessage(result);
        if (message) {
          setError(message);
        }
        setCheckingGate(false);
        return;
      }

      // No biometrics — unlock via current password on the form itself.
      setUnlocked(true);
      setCheckingGate(false);
    }

    void runGate();
    return () => {
      mounted = false;
    };
  }, [biometricEnabled, t]);

  function finishSuccess(): void {
    setSuccessVisible(false);
    goBackOrHome();
  }

  async function handleSubmit(): Promise<void> {
    if (isSubmitting) return;
    Keyboard.dismiss();
    setError(null);

    if (currentPassword.length < 8) {
      setError(t("auth.passwordTooShort"));
      return;
    }
    if (newPassword.length < 8) {
      setError(t("auth.passwordTooShort"));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t("auth.passwordMismatch"));
      return;
    }
    if (currentPassword === newPassword) {
      setError(t("auth.passwordMustDiffer"));
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await postWithAuth<ChangePasswordOutput>("/api/mobile/auth/change-password", {
        currentPassword,
        newPassword
      });

      if (!result.success) {
        setError(result.error);
        return;
      }

      const sessionError = await signInWithSession(
        result.data.accessToken,
        result.data.refreshToken
      );
      if (sessionError) {
        setError(t("common.sessionExpired"));
        return;
      }

      await setBiometricEnabled(false);
      setClearedBiometrics(biometricEnabled);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccessVisible(true);
    } finally {
      setIsSubmitting(false);
    }
  }

  if (checkingGate) {
    return (
      <SafeAreaView style={styles.root} edges={["top"]}>
        <PageHeader title={t("settings.changePassword")} onBack={goBackOrHome} />
        <ScreenLoader />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <PageHeader title={t("settings.changePassword")} onBack={goBackOrHome} />

      {unlocked ? (
        <KeyboardForm showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          <Text style={styles.subtitle}>{t("auth.changePasswordSubtitle")}</Text>
          <AuthField
            kind="current-password"
            label={t("auth.currentPasswordLabel")}
            value={currentPassword}
            editable={!isSubmitting}
            onChangeText={value => { setError(null); setCurrentPassword(value); }}
          />
          <AuthField
            kind="new-password"
            label={t("auth.newPasswordLabel")}
            value={newPassword}
            hint={t("auth.passwordRequirements")}
            editable={!isSubmitting}
            onChangeText={value => { setError(null); setNewPassword(value); }}
          />
          <AuthField
            kind="new-password"
            label={t("auth.confirmPasswordLabel")}
            value={confirmPassword}
            editable={!isSubmitting}
            onChangeText={value => { setError(null); setConfirmPassword(value); }}
            returnKeyType="done"
            onSubmitEditing={handleSubmit}
          />
          {error && <FormText error>{error}</FormText>}
          <FormAction label={t("auth.changePasswordSubmit")} onPress={handleSubmit} busy={isSubmitting} />
        </KeyboardForm>
      ) : (
        <View style={styles.loading}>
          <Text style={styles.subtitle}>{error ?? t("auth.changePasswordGateBody")}</Text>
          <AppButton
            label={t("biometric.usePassword")}
            onPress={() => {
              // The server verifies the current password on submission.
              setError(null);
              setUnlocked(true);
            }}
          />
        </View>
      )}

      <Modal
        visible={successVisible}
        transparent
        animationType="fade"
        onRequestClose={finishSuccess}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.successCard}>
            <View style={styles.successIconWrap}>
              <Ionicons name="checkmark-circle" size={40} color={colors.success} />
            </View>
            <Text style={styles.successTitle}>{t("auth.changePasswordSuccessTitle")}</Text>
            <Text style={styles.successBody}>{t("auth.changePasswordSuccess")}</Text>
            {clearedBiometrics ? (
              <Text style={styles.successNote}>{t("auth.changePasswordSuccessBiometric")}</Text>
            ) : null}
            <AppButton label={t("common.done")} onPress={finishSuccess} />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.background
    },
    topBar: {
      minHeight: 48,
      paddingHorizontal: 12,
      flexDirection: "row",
      alignItems: "center"
    },
    backBtn: {
      width: 40,
      height: 40,
      alignItems: "center",
      justifyContent: "center"
    },
    topTitle: {
      flex: 1,
      textAlign: "center",
      fontSize: fontSize.body,
      fontWeight: fontWeight.semibold,
      color: colors.text
    },
    topSpacer: { width: 40 },
    headerRule: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border
    },
    loading: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 20,
      gap: 16
    },
    content: {
      flexGrow: 1,
      paddingHorizontal: 20,
      paddingTop: 16,
      paddingBottom: 20,
      gap: 12
    },
    subtitle: {
      color: colors.textSecondary,
      fontSize: fontSize.body,
      lineHeight: 22
    },
    button: {
      minHeight: 52,
      borderRadius: 12,
      backgroundColor: colors.brand,
      alignItems: "center",
      justifyContent: "center",
      marginTop: 8
    },
    buttonText: {
      color: colors.onBrand,
      fontSize: fontSize.body,
      fontWeight: fontWeight.semibold
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      alignItems: "center",
      justifyContent: "center",
      padding: 24
    },
    successCard: {
      width: "100%",
      maxWidth: 360,
      borderRadius: 16,
      backgroundColor: colors.surface,
      paddingHorizontal: 20,
      paddingTop: 28,
      paddingBottom: 20,
      alignItems: "center",
      gap: 10
    },
    successIconWrap: {
      marginBottom: 4
    },
    successTitle: {
      fontSize: fontSize.title,
      fontWeight: fontWeight.semibold,
      color: colors.text,
      textAlign: "center"
    },
    successBody: {
      fontSize: fontSize.body,
      color: colors.textSecondary,
      lineHeight: 22,
      textAlign: "center"
    },
    successNote: {
      fontSize: fontSize.secondary,
      color: colors.textMuted,
      lineHeight: 20,
      textAlign: "center",
      marginTop: 2
    },
    successBtn: {
      alignSelf: "stretch",
      minHeight: 52,
      borderRadius: 12,
      backgroundColor: colors.brand,
      alignItems: "center",
      justifyContent: "center",
      marginTop: 12
    }
  });
}
