import { useMemo, useState } from "react";
import {
  Alert,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { usePreferences } from "@/contexts/preferences-context";
import {
  authenticateWithBiometrics,
  getBiometricAvailability
} from "@/lib/biometrics";
import { fontWeight, fontSize, useTheme } from "@/theme";
import type { ThemeColors } from "@/theme";

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

type SettingLink = {
  key: string;
  label: string;
  hint?: string;
  icon: IoniconName;
  onPress: () => void;
};

type ToggleRowProps = {
  icon: IoniconName;
  label: string;
  hint?: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
  colors: ThemeColors;
  styles: ReturnType<typeof createStyles>;
};

function ToggleRow({
  icon,
  label,
  hint,
  value,
  onValueChange,
  disabled,
  colors,
  styles
}: ToggleRowProps): React.ReactElement {
  return (
    <View style={[styles.row, disabled ? styles.rowDisabled : null]}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={22} color={colors.brand} />
      </View>
      <View style={styles.rowCopy}>
        <Text style={styles.rowLabel}>{label}</Text>
        {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
      </View>
      <View style={styles.rowTrailing}>
        <Switch
          value={value}
          onValueChange={onValueChange}
          disabled={disabled}
          trackColor={{ false: colors.switchTrackOff, true: colors.switchTrackOn }}
          thumbColor={value ? colors.brand : colors.switchThumbOff}
        />
      </View>
    </View>
  );
}

export default function SettingsScreen(): React.ReactElement {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {
    biometricEnabled,
    themeMode,
    language,
    amountsSensitive,
    setBiometricEnabled,
    markBiometricPromptShown,
    setThemeMode,
    setAmountsSensitive
  } = usePreferences();
  const isDarkMode = themeMode === "dark";
  const languageHint = language === "en" ? t("settings.languageEn") : t("settings.languageFr");

  const [biometricBusy, setBiometricBusy] = useState(false);
  const links: SettingLink[] = [
    {
      key: "password",
      label: t("settings.changePassword"),
      icon: "lock-closed-outline",
      onPress: () => { router.push("/(tabs)/account/change-password"); }
    },
    {
      key: "language",
      label: t("settings.language"),
      hint: languageHint,
      icon: "language-outline",
      onPress: () => { router.push("/(tabs)/account/language"); }
    },
    {
      key: "delete-account",
      label: t("settings.deleteAccount"),
      hint: t("settings.deleteAccountHint"),
      icon: "trash-outline",
      onPress: () => { router.push("/(tabs)/account/delete-account"); }
    }
  ];

  async function handleDisableBiometric(): Promise<void> {
    setBiometricBusy(true);
    try {
      await setBiometricEnabled(false);
    } finally {
      setBiometricBusy(false);
    }
  }

  async function handleEnableBiometric(): Promise<void> {
    setBiometricBusy(true);
    try {
      const availability = await getBiometricAvailability();
      if (!availability.hardware) {
        Alert.alert(t("common.info"), t("biometric.unavailable"));
        return;
      }
      if (!availability.enrolled) {
        Alert.alert(t("common.info"), t("biometric.notEnrolled"));
        return;
      }

      const auth = await authenticateWithBiometrics(t("biometric.enablePrompt"));
      if (!auth.success) {
        return;
      }

      await setBiometricEnabled(true);
      await markBiometricPromptShown();
    } catch {
      Alert.alert(t("common.error"), t("biometric.enableFailed"));
    } finally {
      setBiometricBusy(false);
    }
  }

  function handleBiometricToggle(next: boolean): void {
    if (biometricBusy) {
      return;
    }
    if (next) {
      void handleEnableBiometric();
      return;
    }
    void handleDisableBiometric();
  }

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <View style={styles.topBar}>
        <Pressable style={styles.backBtn} onPress={() => { router.back(); }} hitSlop={10}>
          <Ionicons name="arrow-back" size={22} color={colors.brand} />
        </Pressable>
        <Text style={styles.topTitle}>{t("settings.title")}</Text>
        <View style={styles.topSpacer} />
      </View>
      <View style={styles.headerRule} />

      <View style={styles.list}>
        {links.map((row, index) => (
          <View key={row.key}>
            <Pressable
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
              onPress={row.onPress}
            >
              <View style={styles.rowIcon}>
                <Ionicons name={row.icon} size={22} color={colors.brand} />
              </View>
              <View style={styles.rowCopy}>
                <Text style={styles.rowLabel}>{row.label}</Text>
                {row.hint ? <Text style={styles.rowHint}>{row.hint}</Text> : null}
              </View>
              <View style={styles.rowTrailing}>
                <Ionicons name="chevron-forward" size={18} color={colors.iconMuted} />
              </View>
            </Pressable>
            {index < links.length - 1 ? <View style={styles.separator} /> : null}
          </View>
        ))}

        <View style={styles.separator} />
        <ToggleRow
          icon="finger-print-outline"
          label={t("settings.biometric")}
          hint={t("settings.biometricHint")}
          value={biometricEnabled}
          onValueChange={handleBiometricToggle}
          disabled={biometricBusy}
          colors={colors}
          styles={styles}
        />
        <View style={styles.separator} />
        <ToggleRow
          icon="eye-off-outline"
          label={t("settings.amountsSensitive")}
          hint={t("settings.amountsSensitiveHint")}
          value={amountsSensitive}
          onValueChange={(next) => { void setAmountsSensitive(next); }}
          colors={colors}
          styles={styles}
        />
        <View style={styles.separator} />
        <ToggleRow
          icon={isDarkMode ? "moon-outline" : "sunny-outline"}
          label={t("settings.darkMode")}
          hint={isDarkMode ? t("settings.themeDark") : t("settings.themeLight")}
          value={isDarkMode}
          onValueChange={(next) => { void setThemeMode(next ? "dark" : "light"); }}
          colors={colors}
          styles={styles}
        />
      </View>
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
    list: {
      marginTop: 4
    },
    row: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 14,
      paddingHorizontal: 20,
      paddingVertical: 14,
      backgroundColor: colors.background
    },
    rowPressed: {
      backgroundColor: colors.backgroundAlt
    },
    rowDisabled: {
      opacity: 0.55
    },
    rowIcon: {
      width: 24,
      height: 22,
      alignItems: "center",
      justifyContent: "center",
      marginTop: 1
    },
    rowCopy: {
      flex: 1,
      gap: 4,
      paddingRight: 4
    },
    rowLabel: {
      fontSize: fontSize.body,
      lineHeight: 22,
      color: colors.textSecondary,
      fontWeight: "500"
    },
    rowHint: {
      fontSize: fontSize.caption,
      lineHeight: 18,
      color: colors.textFaint
    },
    rowTrailing: {
      minHeight: 22,
      justifyContent: "center",
      alignSelf: "center"
    },
    separator: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
      marginLeft: 58
    },
  });
}
