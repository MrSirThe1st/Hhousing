import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { fontSize, fontWeight, useTheme } from "@/theme";

type RefreshErrorBannerProps = {
  message: string;
  onRetry: () => void;
};

export function RefreshErrorBanner({ message, onRetry }: RefreshErrorBannerProps): React.ReactElement {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <View
      style={[styles.root, { borderColor: colors.border, backgroundColor: colors.surface }]}
      accessibilityRole="alert"
    >
      <Text style={[styles.message, { color: colors.danger }]}>{message}</Text>
      <Pressable onPress={onRetry} accessibilityRole="button" accessibilityLabel={t("common.retry")}>
        <Text style={[styles.retry, { color: colors.brand }]}>{t("common.retry")}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8
  },
  message: {
    fontSize: fontSize.secondary,
    lineHeight: 20
  },
  retry: {
    fontSize: fontSize.secondary,
    fontWeight: fontWeight.semibold
  }
});
