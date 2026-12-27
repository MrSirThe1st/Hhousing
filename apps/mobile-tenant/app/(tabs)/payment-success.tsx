import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import {
  MOBILE_MONEY_PROVIDERS,
  MobileMoneyLogo,
  type MobileMoneyProviderCode
} from "@/components/mobile-money-logos";
import { getWithAuth } from "@/lib/api-client";
import { env } from "@/lib/env";
import { ScreenLoader } from "@/components/universal-loading-state";
import { formatAmount, formatLocaleDateTime } from "@/i18n/format";
import { fontSize, fontWeight, useTheme } from "@/theme";
import type { ThemeColors } from "@/theme";

function isProviderCode(value: string | undefined): value is MobileMoneyProviderCode {
  return value === "AIRTEL_COD" || value === "ORANGE_COD" || value === "VODACOM_MPESA_COD";
}

type Transaction = {
  transactionId: string;
  status: string;
  totalAmount: number;
  currencyCode: string;
  provider: string;
  completedAtIso: string | null;
};

export default function PaymentSuccessScreen(): React.ReactElement {
  const { transactionId } = useLocalSearchParams<{ transactionId?: string }>();
  if (!env.mobilePaymentsEnabled || typeof transactionId !== "string" || !/^[a-zA-Z0-9_-]+$/.test(transactionId)) {
    return <Redirect href="/(tabs)/payments" />;
  }
  return <VerifiedPayment key={transactionId} transactionId={transactionId} />;
}

function VerifiedPayment({ transactionId }: { transactionId: string }): React.ReactElement {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [payment, setPayment] = useState<Transaction | null>();

  useEffect(() => {
    let current = true;
    void getWithAuth<Transaction>(`/api/mobile/payments/pay-balance/${transactionId}/status`).then((result) => {
      if (!current) return;
      const record = result.success ? result.data : null;
      setPayment(record?.transactionId === transactionId && record.status === "completed"
        && Number.isFinite(record.totalAmount) && record.totalAmount > 0 && record.currencyCode
        ? record : null);
    });
    return () => { current = false; };
  }, [transactionId]);

  if (payment === undefined) return <ScreenLoader />;
  if (!payment) return <Redirect href="/(tabs)/payments" />;

  const providerCode = isProviderCode(payment.provider) ? payment.provider : null;
  const providerLabel = MOBILE_MONEY_PROVIDERS.find((item) => item.code === providerCode)?.label ?? "Mobile Money";
  const paidAtLabel = payment.completedAtIso
    ? formatLocaleDateTime(payment.completedAtIso, {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      })
    : "";

  const amountLabel = formatAmount(payment.totalAmount, payment.currencyCode);

  return (
    <SafeAreaView style={styles.root} edges={["top", "bottom"]}>
      <View style={styles.content}>
        <View style={styles.hero}>
          <View style={styles.checkCircle}>
            <Ionicons name="checkmark" size={40} color={colors.onBrand} />
          </View>
          <Text style={styles.title}>{t("payments.success.title")}</Text>
          <Text style={styles.subtitle}>{t("payments.success.subtitle")}</Text>
          <Text style={styles.amount}>{amountLabel}</Text>
        </View>

        <View style={styles.card}>
          {providerCode ? (
            <View style={styles.logoSlot}>
              <MobileMoneyLogo code={providerCode} height={72} />
            </View>
          ) : null}
          <Text style={styles.providerLabel}>{providerLabel}</Text>
          {paidAtLabel ? (
            <View style={styles.row}>
              <Text style={styles.rowLabel}>{t("payments.success.date")}</Text>
              <Text style={styles.rowValue}>{paidAtLabel}</Text>
            </View>
          ) : null}
          {transactionId ? (
            <View style={styles.row}>
              <Text style={styles.rowLabel}>{t("payments.success.reference")}</Text>
              <Text style={styles.rowValue} numberOfLines={1}>
                {transactionId.slice(0, 8).toUpperCase()}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.actions}>
          <Pressable
            style={styles.secondaryBtn}
            onPress={() => { router.replace("/(tabs)/payments"); }}
          >
            <Text style={styles.secondaryBtnText}>{t("payments.success.done")}</Text>
          </Pressable>
        </View>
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
    content: {
      flex: 1,
      paddingHorizontal: 24,
      paddingTop: 24,
      paddingBottom: 16,
      justifyContent: "space-between"
    },
    hero: {
      alignItems: "center",
      gap: 10,
      paddingTop: 28
    },
    checkCircle: {
      width: 76,
      height: 76,
      borderRadius: 38,
      backgroundColor: colors.brand,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 8
    },
    title: {
      fontSize: fontSize.title,
      fontWeight: "700",
      color: colors.text,
      textAlign: "center"
    },
    subtitle: {
      fontSize: fontSize.secondary,
      color: colors.textMuted,
      textAlign: "center",
      lineHeight: 20,
      maxWidth: 280
    },
    amount: {
      marginTop: 8,
      fontSize: fontSize.display,
      fontWeight: "700",
      color: colors.text
    },
    card: {
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: 16,
      gap: 12
    },
    logoSlot: {
      height: 72,
      alignItems: "center",
      justifyContent: "center"
    },
    providerLabel: {
      fontSize: fontSize.body,
      fontWeight: "700",
      color: colors.text,
      textAlign: "center",
      marginTop: -4
    },
    row: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 12
    },
    rowLabel: {
      fontSize: fontSize.secondary,
      color: colors.textMuted,
      fontWeight: fontWeight.semibold
    },
    rowValue: {
      flexShrink: 1,
      fontSize: fontSize.secondary,
      color: colors.text,
      fontWeight: "700",
      textAlign: "right"
    },
    actions: {
      gap: 10
    },
    secondaryBtn: {
      height: 52,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      alignItems: "center",
      justifyContent: "center"
    },
    secondaryBtnText: {
      color: colors.text,
      fontSize: fontSize.body,
      fontWeight: "700"
    }
  });
}
