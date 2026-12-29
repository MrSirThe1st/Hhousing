import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { fontSize, fontWeight, useTheme } from "@/theme";

type PageHeaderProps = {
  title: string;
  onBack: () => void;
  hideBack?: boolean;
  right?: ReactNode;
};

export function PageHeader({
  title,
  onBack,
  hideBack = false,
  right
}: PageHeaderProps): React.ReactElement {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <View>
      <View style={styles.row}>
        <Pressable
          style={styles.side}
          onPress={onBack}
          hitSlop={10}
          disabled={hideBack}
          accessibilityRole="button"
          accessibilityLabel={t("common.back")}
        >
          {hideBack ? null : <Ionicons name="arrow-back" size={22} color={colors.brand} />}
        </Pressable>
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
          {title}
        </Text>
        <View style={styles.side}>{right ?? null}</View>
      </View>
      <View style={[styles.rule, { backgroundColor: colors.border }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 48,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center"
  },
  side: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center"
  },
  title: {
    flex: 1,
    textAlign: "center",
    fontSize: fontSize.body,
    fontWeight: fontWeight.semibold
  },
  rule: {
    height: StyleSheet.hairlineWidth
  }
});
