import { useEffect, useMemo, useState } from "react";
import {
  Image,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View
} from "react-native";
import { useTranslation } from "react-i18next";
import { AppLoader } from "@/components/universal-loading-state";
import { BiometricGlyph } from "@/components/biometric-glyph";
import { useAuth } from "@/contexts/auth-context";
import { useBiometricLock } from "@/contexts/biometric-lock-context";
import {
  getBiometricAvailability,
  type BiometricModality
} from "@/lib/biometrics";
import { fontSize, useTheme } from "@/theme";
import type { ThemeColors } from "@/theme";

export function BiometricLockScreen(): React.ReactElement | null {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { isLocked, isAuthenticating, lastError, unlock, clearLastError } =
    useBiometricLock();
  const { signOut } = useAuth();
  const [modality, setModality] = useState<BiometricModality>("biometric");

  useEffect(() => {
    if (!isLocked) {
      return;
    }

    let mounted = true;
    void getBiometricAvailability().then((availability) => {
      if (mounted) {
        setModality(availability.modality);
      }
    });
    return () => {
      mounted = false;
    };
  }, [isLocked]);

  if (!isLocked) {
    return null;
  }

  return (
    <Modal visible onRequestClose={() => {}}>
      <View style={styles.root} accessibilityViewIsModal>
        <View style={styles.content}>
          <Image
            source={require("../../assets/door_logo.png")}
            style={styles.logo}
            resizeMode="contain"
          />
          <Text style={styles.title}>{t("common.appName")}</Text>
          <Text style={styles.subtitle}>{t("biometric.lockTitle")}</Text>

          {lastError ? <Text style={styles.error}>{lastError}</Text> : null}

          <Pressable
            style={[styles.button, isAuthenticating ? styles.buttonDisabled : null]}
            onPress={() => {
              clearLastError();
              void unlock();
            }}
            disabled={isAuthenticating}
          >
            {isAuthenticating ? (
              <AppLoader size="small" tone="onBrand" />
            ) : (
              <>
                <BiometricGlyph
                  modality={
                    modality === "biometric"
                      ? Platform.OS === "ios"
                        ? "face"
                        : "fingerprint"
                      : modality
                  }
                  size={22}
                  color={colors.onBrand}
                />
                <Text style={styles.buttonText}>{t("biometric.unlockCta")}</Text>
              </>
            )}
          </Pressable>

          <Pressable
            style={styles.secondary}
            onPress={() => {
              void signOut();
            }}
            disabled={isAuthenticating}
          >
            <Text style={styles.signOutText}>{t("account.signOut")}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: {
      ...StyleSheet.absoluteFillObject,
      zIndex: 1000,
      backgroundColor: colors.backgroundAlt,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 24
    },
    content: {
      width: "100%",
      maxWidth: 360,
      alignItems: "center",
      gap: 12
    },
    logo: {
      width: 72,
      height: 108,
      marginBottom: 4
    },
    title: {
      color: colors.brand,
      fontSize: fontSize.display,
      fontWeight: "700"
    },
    subtitle: {
      color: colors.textMuted,
      fontSize: fontSize.title,
      textAlign: "center",
      marginBottom: 8,
      lineHeight: 24
    },
    error: {
      color: colors.danger,
      fontSize: fontSize.secondary,
      textAlign: "center"
    },
    button: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 10,
      width: "100%",
      minHeight: 56,
      borderRadius: 10,
      backgroundColor: colors.brand,
      marginTop: 8
    },
    buttonDisabled: {
      opacity: 0.65
    },
    buttonText: {
      color: colors.onBrand,
      fontSize: fontSize.emphasis,
      fontWeight: "700"
    },
    secondary: {
      paddingVertical: 10,
      paddingHorizontal: 16
    },
    signOutText: {
      color: colors.textMuted,
      fontSize: fontSize.secondary,
      fontWeight: "500"
    },
  });
}
