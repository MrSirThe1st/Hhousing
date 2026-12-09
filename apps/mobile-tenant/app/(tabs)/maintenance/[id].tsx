import { useCallback, useEffect, useMemo, useState } from "react";
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { ScreenShell } from "@/components/screen-shell";
import { PageHeader } from "@/components/page-header";
import { ErrorState } from "@/components/error-state";
import { ScreenLoader } from "@/components/universal-loading-state";
import { getWithAuth } from "@/lib/api-client";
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
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [detail, setDetail] = useState<MaintenanceDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);

  const load = useCallback(async (): Promise<void> => {
    if (!params.id) {
      setError(t("maintenance.missing"));
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    setIsOffline(false);
    try {
      const result = await getWithAuth<MaintenanceDetail>(`/api/mobile/maintenance/${params.id}`);
      if (!result.success) {
        if (result.code === "NETWORK_ERROR") {
          setIsOffline(true);
        }
        setError(result.code === "NETWORK_ERROR" ? t("common.offline") : result.error);
        return;
      }
      setDetail(result.data);
    } finally {
      setIsLoading(false);
    }
  }, [params.id, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const request = detail?.request;

  return (
    <ScreenShell title={t("maintenance.detailTitle")}>
      <PageHeader title={t("maintenance.detailTitle")} onBack={() => { router.back(); }} />
      {isLoading ? <ScreenLoader /> : error || !request ? (
        <ErrorState offline={isOffline} error={error ?? t("maintenance.missing")} onRetry={() => { void load(); }} />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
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
    content: { paddingBottom: 40, gap: 10 },
    title: { color: colors.text, fontSize: fontSize.title, fontWeight: fontWeight.bold },
    meta: { color: colors.textMuted, fontSize: fontSize.secondary },
    body: { color: colors.text, fontSize: fontSize.secondary, lineHeight: 22 },
    photos: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    photo: { width: 96, height: 96, borderRadius: 12, backgroundColor: colors.surfaceMuted }
  });
}
