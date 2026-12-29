import { useState, type PropsWithChildren } from "react";
import {
  Image, Pressable, StyleSheet,
  Text, View, type TextInputProps
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { FormInput, KeyboardForm } from "@/components/keyboard-form";
import { AppButton } from "@/components/app-button";
import { AppLoader } from "@/components/universal-loading-state";
import { fontSize, fontWeight, lightColors, useTheme } from "@/theme";

export function FormScroll({ children }: PropsWithChildren): React.ReactElement {
  return <KeyboardForm contentContainerStyle={styles.scroll}>{children}</KeyboardForm>;
}

export function AuthScreen({ title, children }: PropsWithChildren<{ title: string }>): React.ReactElement {
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: colors.backgroundAlt }]}>
      <FormScroll>
        <View style={styles.brand}>
          <Image source={require("../../assets/door_logo.png")} style={styles.logo} resizeMode="contain" />
          <Text style={[styles.wordmark, { color: colors.text }]}>{t("common.appName")}</Text>
        </View>
        <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>{title}</Text>
          {children}
        </View>
      </FormScroll>
    </SafeAreaView>
  );
}

export function FormText({ children, error = false }: PropsWithChildren<{ error?: boolean }>): React.ReactElement {
  const { colors } = useTheme();
  return (
    <Text
      accessibilityRole={error ? "alert" : undefined}
      accessibilityLiveRegion={error ? "polite" : undefined}
      style={[styles.body, { color: error ? colors.danger : colors.textSecondary }]}
    >
      {children}
    </Text>
  );
}

type ActionProps = {
  label: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  busy?: boolean;
};

export function FormAction({ label, onPress, secondary, disabled, busy }: ActionProps): React.ReactElement {
  const { colors, isDark } = useTheme();
  const { t } = useTranslation();
  const accent = isDark ? lightColors.brandMuted : colors.brand;

  if (!secondary) {
    return (
      <AppButton
        label={label}
        onPress={onPress}
        disabled={disabled}
        pending={busy}
      />
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={busy ? t("common.loading") : label}
      accessibilityState={{ busy, disabled: busy || disabled }}
      disabled={busy || disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        { backgroundColor: "transparent" },
        pressed && styles.pressed
      ]}
    >
      {busy ? <AppLoader size="small" tone="brand" /> : (
        <Text style={[styles.actionLabel, { color: disabled ? colors.textSecondary : accent }]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

type AuthFieldProps = Pick<TextInputProps, "onChangeText" | "value" | "editable" | "onSubmitEditing" | "returnKeyType"> & {
  kind: "phone" | "email" | "current-password" | "new-password";
  label: string;
  hint?: string;
};

export function AuthField({ kind, label, hint, ...props }: AuthFieldProps): React.ReactElement {
  const { colors, isDark } = useTheme();
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  const phone = kind === "phone";
  const email = kind === "email";
  const password = !phone && !email;
  const accent = isDark ? lightColors.brandMuted : colors.brand;
  return (
    <View style={styles.group}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      <View style={[styles.field, {
        backgroundColor: colors.inputBg,
        borderColor: focused ? accent : colors.inputBorder
      }]}>
        <Ionicons name={phone ? "call-outline" : email ? "mail-outline" : "lock-closed-outline"} size={18} color={colors.textSecondary} />
        {phone && <Text style={[styles.label, { color: colors.text }]}>+243</Text>}
        <FormInput
          {...props}
          accessibilityLabel={label}
          autoComplete={kind === "phone" ? "tel" : kind}
          importantForAutofill="yes"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType={phone ? "phone-pad" : email ? "email-address" : "default"}
          secureTextEntry={password && !visible}
          selectionColor={accent}
          placeholder={phone ? "990 000 000" : email ? t("auth.emailPlaceholder") : t("auth.passwordPlaceholder")}
          placeholderTextColor={colors.textSecondary}
          style={[styles.input, { backgroundColor: colors.inputBg, color: colors.text }]}
          underlineColorAndroid="transparent"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
        {password && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(visible ? "auth.hidePassword" : "auth.showPassword")}
            onPress={() => setVisible(prev => !prev)}
            style={styles.eye}
          >
            <Ionicons name={visible ? "eye-off-outline" : "eye-outline"} size={20} color={colors.textSecondary} />
          </Pressable>
        )}
      </View>
      {hint && <Text style={[styles.hint, { color: colors.textSecondary }]}>{hint}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scroll: { flexGrow: 1, width: "100%", maxWidth: 480, alignSelf: "center", justifyContent: "center", paddingHorizontal: 16, paddingVertical: 24, gap: 22 },
  brand: { flexDirection: "row", gap: 10, justifyContent: "center", alignItems: "center" },
  logo: { width: 28, height: 42 },
  wordmark: { fontSize: fontSize.emphasis, fontWeight: fontWeight.bold },
  panel: { padding: 20, gap: 14, borderWidth: StyleSheet.hairlineWidth, borderRadius: 20 },
  heading: { fontWeight: fontWeight.bold, fontSize: fontSize.display, textAlign: "center" },
  body: { fontSize: fontSize.body, lineHeight: 21, textAlign: "center" },
  group: { gap: 6 },
  label: { fontSize: fontSize.body, fontWeight: fontWeight.semibold },
  hint: { fontSize: fontSize.secondary, lineHeight: 18 },
  field: { minHeight: 52, flexDirection: "row", gap: 8, alignItems: "center", paddingHorizontal: 12, borderRadius: 12, borderWidth: 1 },
  input: { flex: 1, minWidth: 0, paddingVertical: 12, paddingHorizontal: 0, fontSize: fontSize.title },
  eye: { width: 44, height: 44, marginRight: -8, alignItems: "center", justifyContent: "center" },
  action: { borderRadius: 12, minHeight: 48, alignItems: "center", justifyContent: "center", padding: 10 },
  pressed: { opacity: 0.8 },
  actionLabel: { fontSize: fontSize.body, fontWeight: fontWeight.semibold, textAlign: "center" }
});
