import { useCallback, useMemo, useState } from "react";
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from "react-native";
import { useTranslation } from "react-i18next";
import { ScreenLoader } from "@/components/universal-loading-state";
import { getWithAuth, type ApiResult } from "@/lib/api-client";
import { cachedGetWithAuth } from "@/lib/query-cache";
import { useCachedScreenData } from "@/hooks/use-cached-screen-data";
import { goBackOrHome } from "@/lib/navigation";
import { PageHeader } from "@/components/page-header";
import { ScreenShell } from "@/components/screen-shell";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { RefreshErrorBanner } from "@/components/refresh-error-banner";
import { ScreenRefreshControl } from "@/components/screen-refresh-control";
import { AppButton } from "@/components/app-button";
import { useAuth } from "@/contexts/auth-context";
import { openWhatsAppMessage } from "@/lib/whatsapp";
import { fontSize, fontWeight, useTheme } from "@/theme";
import type { ThemeColors } from "@/theme";

type ServiceProviderItem = {
  id: string;
  name: string;
  phone: string;
  whatsappPhone: string | null;
  description: string | null;
  city: string | null;
  quartier: string | null;
  categoryId: string;
  categoryName: string;
  isVerified: boolean;
  isPlatform: boolean;
  trustLabel: "verified" | "landlord_added";
};

type ServicesOutput = { providers: ServiceProviderItem[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function normalizeProvider(value: unknown, index: number): ServiceProviderItem {
  const raw = isRecord(value) ? value : {};
  const trustLabel = raw.trustLabel === "verified" ? "verified" : "landlord_added";

  return {
    id: asString(raw.id, `provider-${index}`),
    name: asString(raw.name, "—"),
    phone: asString(raw.phone),
    whatsappPhone: typeof raw.whatsappPhone === "string" ? raw.whatsappPhone : null,
    description: typeof raw.description === "string" ? raw.description : null,
    city: typeof raw.city === "string" ? raw.city : null,
    quartier: typeof raw.quartier === "string" ? raw.quartier : null,
    categoryId: asString(raw.categoryId),
    categoryName: asString(raw.categoryName, "—"),
    isVerified: raw.isVerified === true,
    isPlatform: raw.isPlatform === true,
    trustLabel
  };
}

export default function ServicesScreen(): React.ReactElement {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { session } = useAuth();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const userId = session?.user.id ?? "";
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const loadProviders = useCallback(async ({ force }: { force: boolean }) => {
    const result: ApiResult<ServicesOutput> = await cachedGetWithAuth(
      userId,
      "/api/mobile/services",
      () => getWithAuth<ServicesOutput>("/api/mobile/services"),
      force
    );
    if (!result.success) {
      return {
        ok: false as const,
        code: result.code,
        offline: result.code === "NETWORK_ERROR",
        error: result.error
      };
    }
    return {
      ok: true as const,
      data: (result.data.providers ?? []).map(normalizeProvider)
    };
  }, [userId]);

  const {
    data: cachedProviders,
    hasData,
    isLoading,
    isRefreshing,
    error,
    isOffline,
    refresh,
    reload
  } = useCachedScreenData<ServiceProviderItem[]>({
    resource: "services",
    enabled: Boolean(userId),
    loader: loadProviders
  });
  const providers = cachedProviders ?? [];

  const grouped = useMemo(() => {
    const map = new Map<string, ServiceProviderItem[]>();
    for (const provider of providers) {
      const key = provider.categoryName || "—";
      const list = map.get(key) ?? [];
      list.push(provider);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [providers]);

  const selected = providers.find((provider) => provider.id === selectedId) ?? null;

  async function callPhone(phone: string): Promise<void> {
    const digits = phone.replace(/[^\d+]/g, "");
    if (!digits) return;
    await Linking.openURL(`tel:${digits}`);
  }

  async function openWhatsApp(phone: string): Promise<void> {
    await openWhatsAppMessage(t("services.whatsappPrefill"), phone);
  }

  if (isLoading) {
    return (
      <ScreenShell title={t("services.title")}>
        <PageHeader title={t("services.title")} onBack={goBackOrHome} />
        <ScreenLoader />
      </ScreenShell>
    );
  }

  return (
    <ScreenShell title={t("services.title")} subtitle={t("services.subtitle")}>
      <PageHeader title={t("services.title")} onBack={goBackOrHome} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={
          <ScreenRefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              void refresh();
            }}
          />
        }
      >
        <Text style={styles.subtitle}>{t("services.subtitle")}</Text>
        {error && !hasData ? (
          <ErrorState
            offline={isOffline}
            error={error}
            onRetry={() => {
              void reload();
            }}
          />
        ) : null}
        {error && hasData ? (
          <RefreshErrorBanner message={error} onRetry={() => { void refresh(); }} />
        ) : null}
        {(!error || hasData) && providers.length === 0 ? (
          <EmptyState
            illustration="house"
            title={t("services.emptyTitle")}
            body={t("services.emptyBody")}
          />
        ) : null}
        {grouped.map(([category, items]) => (
            <View key={category} style={styles.section}>
              <Text style={styles.sectionTitle}>{category}</Text>
              {items.map((provider) => {
                const isOpen = selected?.id === provider.id;
                return (
                  <View key={provider.id} style={styles.card}>
                    <Pressable onPress={() => setSelectedId(isOpen ? null : provider.id)}>
                      <Text style={styles.name}>{provider.name}</Text>
                      <Text style={styles.badge}>
                        {provider.trustLabel === "verified"
                          ? t("services.verified")
                          : t("services.landlordAdded")}
                      </Text>
                      {(provider.quartier || provider.city) ? (
                        <Text style={styles.meta}>
                          {[provider.quartier, provider.city].filter(Boolean).join(", ")}
                        </Text>
                      ) : null}
                    </Pressable>

                    {isOpen ? (
                      <View style={styles.detail}>
                        {provider.description ? (
                          <Text style={styles.description}>{provider.description}</Text>
                        ) : null}
                        <Text style={styles.phone}>{provider.phone}</Text>
                        <View style={styles.actions}>
                          <AppButton
                            label={t("services.call")}
                            onPress={() => { void callPhone(provider.phone); }}
                            style={styles.actionButton}
                          />
                          {provider.whatsappPhone || provider.phone ? (
                            <AppButton
                              label={t("services.whatsapp")}
                              onPress={() => {
                                void openWhatsApp(provider.whatsappPhone || provider.phone);
                              }}
                              style={[styles.actionButton, styles.whatsappButton]}
                            />
                          ) : null}
                        </View>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
        ))}
      </ScrollView>
    </ScreenShell>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    subtitle: {
      fontSize: fontSize.secondary,
      color: colors.textMuted,
      marginBottom: 4
    },
    content: {
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 40,
      gap: 16
    },
    section: {
      gap: 10
    },
    sectionTitle: {
      fontSize: fontSize.secondary,
      fontWeight: fontWeight.bold,
      color: colors.textMuted,
      textTransform: "uppercase",
      letterSpacing: 0.4
    },
    card: {
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: 14,
      gap: 6
    },
    name: {
      fontSize: fontSize.title,
      fontWeight: fontWeight.bold,
      color: colors.text
    },
    badge: {
      fontSize: fontSize.caption,
      color: colors.brand,
      fontWeight: fontWeight.semibold
    },
    meta: {
      fontSize: fontSize.secondary,
      color: colors.textMuted
    },
    detail: {
      marginTop: 10,
      gap: 10,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: 10
    },
    description: {
      fontSize: fontSize.secondary,
      color: colors.text,
      lineHeight: 20
    },
    phone: {
      fontSize: fontSize.secondary,
      color: colors.textMuted
    },
    actions: {
      flexDirection: "row",
      gap: 8
    },
    actionButton: {
      flex: 1
    },
    whatsappButton: {
      backgroundColor: "#128C7E",
      borderColor: "#128C7E"
    }
  });
}
