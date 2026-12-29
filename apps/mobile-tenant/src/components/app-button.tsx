import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from "react-native";
import { AppLoader } from "@/components/universal-loading-state";
import { fontSize, fontWeight, useTheme } from "@/theme";

type AppButtonVariant = "primary" | "secondary" | "danger";

type AppButtonProps = {
  label: string;
  onPress: () => void;
  variant?: AppButtonVariant;
  disabled?: boolean;
  pending?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
};

export function AppButton({
  label,
  onPress,
  variant = "primary",
  disabled = false,
  pending = false,
  icon,
  style,
  accessibilityLabel
}: AppButtonProps): React.ReactElement {
  const { colors } = useTheme();
  const isDisabled = disabled || pending;
  const backgroundColor =
    variant === "primary" ? colors.brand : variant === "danger" ? colors.danger : colors.surface;
  const borderColor = variant === "secondary" ? colors.border : backgroundColor;
  const textColor = variant === "secondary" ? colors.brand : colors.onBrand;
  const spinnerTone = variant === "secondary" ? "brand" : "onBrand";

  return (
    <Pressable
      style={[
        styles.button,
        { backgroundColor, borderColor, opacity: isDisabled ? 0.7 : 1 },
        style
      ]}
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: pending }}
    >
      {pending ? <AppLoader size="small" tone={spinnerTone} /> : icon}
      <Text style={[styles.label, { color: textColor }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8
  },
  label: {
    fontSize: fontSize.body,
    fontWeight: fontWeight.semibold
  }
});
