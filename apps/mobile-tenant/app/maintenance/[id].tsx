import { useCallback, useMemo } from "react";
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { ScreenShell } from "@/components/screen-shell";
import { PageHeader } from "@/components/page-header";
import { ErrorState } from "@/components/error-state";
import { ScreenLoader } from "@/components/universal-loading-state";
import { RefreshErrorBanner } from "@/components/refresh-error-banner";
import { ScreenRefreshControl } from "@/components/screen-refresh-control";
import { getWithAuth } from "@/lib/api-client";
import { cachedGetWithAuth } from "@/lib/query-cache";
import { useCachedScreenData } from "@/hooks/use-cached-screen-data";
import { goBackOrHome } from "@/lib/navigation";
import { useAuth } from "@/contexts/auth-context";
import { fontSize, fontWeight, useTheme } from "@/theme";
import type { ThemeColors } from "@/theme";

type MaintenanceDetail = {
  request: {
    id: string;
    title: string;
    description: string;
    priority: "low" | "medium" | "high" | "urgent";
    status: "open" | "in_progress" | "resolved" | "cancelled";
    assignedToName: string | null;
    resolutionNotes: string | null;
    photoUrls: string[];
  };
  timeline: Array<{ id: string; eventType: string; note: string | null }>;
};

export default function MaintenanceDetailScreen(): React.ReactElement {
  const params = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { session } = useAuth();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const userId = session?.user.id ?? "";
  const requestId = params.id ?? "";

  const loadDetail = useCallback(async ({ force }: { force: boolean }) => {
    if (!requestId) {
      return {
        ok: false as const,
        code: "NOT_FOUND",
        offline: false,
        error: t("maintenance.missing")
      };
    }
    const result = await cachedGetWithAuth(
      userId,
      `/api/mobile/maintenance/${requestId}`,
      () => getWithAuth<MaintenanceDetail>(`/api/mobile/maintenance/${requestId}`),
      force
    );
    if (!result.success) {
      return {
        ok: false as const,
        code: result.code,
        offline: result.code === "NETWORK_ERROR",
        error: result.code === "NETWORK_ERROR" ? t("common.offline") : result.error
      };
    }
    return { ok: true as const, data: result.data };
  }, [requestId, t, userId]);

  const {
    data: detail,
    hasData,
    isLoading,
    isRefreshing,
    error,
    isOffline,
    refresh,
    reload
  } = useCachedScreenData<MaintenanceDetail>({
    resource: `maintenance:${requestId}`,
    enabled: Boolean(userId),
    loader: loadDetail
  });

  const request = detail?.request;

  return (
    <ScreenShell title={t("maintenance.detailTitle")}>
      <PageHeader title={t("maintenance.detailTitle")} onBack={goBackOrHome} />
      {isLoading ? <ScreenLoader /> : (error && !hasData) || !request ? (
        <View style={styles.content}>
          <ErrorState offline={isOffline} error={error ?? t("maintenance.missing")} onRetry={() => { void reload(); }} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <ScreenRefreshControl
              refreshing={isRefreshing}
              onRefresh={() => { void refresh(); }}
            />
          }
        >
          {error && hasData ? <RefreshErrorBanner message={error} onRetry={() => { void refresh(); }} /> : null}
          <Text style={styles.title}>{request.title}</Text>
          <Text style={styles.meta}>
            {t(`maintenance.priority.${request.priority}`)} · {t(`maintenance.status.${request.status}`)}
          </Text>
          <Text style={styles.body}>{request.description}</Text>
          {request.assignedToName ? (
            <Text style={styles.meta}>{t("maintenance.assigned", { name: request.assignedToName })}</Text>
          ) : null}
          {request.resolutionNotes ? (
            <Text style={styles.body}>{request.resolutionNotes}</Text>
          ) : null}
          <View style={styles.photos}>
            {request.photoUrls.map((url) => (
              <Pressable key={url} onPress={() => { void Linking.openURL(url); }}>
                <Image source={{ uri: url }} style={styles.photo} />
              </Pressable>
            ))}
          </View>
        </ScrollView>
      )}
    </ScreenShell>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 40, gap: 10 },
    title: { color: colors.text, fontSize: fontSize.title, fontWeight: fontWeight.bold },
    meta: { color: colors.textMuted, fontSize: fontSize.secondary },
    body: { color: colors.text, fontSize: fontSize.secondary, lineHeight: 22 },
    photos: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    photo: { width: 96, height: 96, borderRadius: 12, backgroundColor: colors.surfaceMuted }
  });
}
