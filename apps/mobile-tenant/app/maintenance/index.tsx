import { FormInput, KeyboardForm } from "@/components/keyboard-form";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Image,
  Pressable,
  Keyboard,
  StyleSheet,
  Text,
  View
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { ScreenShell } from "@/components/screen-shell";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { ScreenLoader } from "@/components/universal-loading-state";
import { AppButton } from "@/components/app-button";
import { RefreshErrorBanner } from "@/components/refresh-error-banner";
import { ScreenRefreshControl } from "@/components/screen-refresh-control";
import { useAuth } from "@/contexts/auth-context";
import { getWithAuth, postWithAuth } from "@/lib/api-client";
import { cachedGetWithAuth, invalidateQueryCache } from "@/lib/query-cache";
import { useCachedScreenData } from "@/hooks/use-cached-screen-data";
import { goBackOrHome } from "@/lib/navigation";
import { deleteMaintenancePhotos, uploadMaintenancePhoto } from "@/lib/upload-maintenance-photo";
import { fontSize, fontWeight, useTheme } from "@/theme";
import type { ThemeColors } from "@/theme";

type Priority = "low" | "medium" | "high" | "urgent";

type MaintenanceRequestView = {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  status: "open" | "in_progress" | "resolved" | "cancelled";
  createdAtIso: string;
};

type PickedPhoto = {
  uri: string;
  mimeType?: string | null;
  uploadedPath?: string;
};

const PRIORITIES: Priority[] = ["low", "medium", "high", "urgent"];

export default function MaintenanceScreen(): React.ReactElement {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { session } = useAuth();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const userId = session?.user.id ?? "";
  const [composing, setComposing] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<Priority>("medium");
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadRequests = useCallback(async ({ force }: { force: boolean }) => {
    const result = await cachedGetWithAuth(
      userId,
      "/api/mobile/maintenance",
      () => getWithAuth<{ requests: MaintenanceRequestView[] }>("/api/mobile/maintenance"),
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
    return { ok: true as const, data: result.data.requests };
  }, [t, userId]);

  const {
    data: cachedRequests,
    hasData,
    isLoading,
    isRefreshing,
    error,
    isOffline,
    refresh,
    reload
  } = useCachedScreenData<MaintenanceRequestView[]>({
    resource: "maintenance",
    enabled: Boolean(userId),
    loader: loadRequests
  });
  const requests = cachedRequests ?? [];

  async function addPhoto(fromCamera: boolean): Promise<void> {
    Keyboard.dismiss();
    if (photos.length >= 4) {
      return;
    }

    setFormError(null);
    try {
      if (fromCamera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
        setFormError(t("maintenance.photoDenied"));
        return;
      }

      const result = fromCamera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.7 })
        : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          quality: 0.7,
          allowsMultipleSelection: true,
          selectionLimit: 4 - photos.length
        });

      if (result.canceled) {
        return;
      }

      setPhotos((current) => [
        ...current,
        ...result.assets.slice(0, 4 - current.length).map((asset) => ({
          uri: asset.uri,
          mimeType: asset.mimeType
        }))
      ].slice(0, 4));
    } catch {
      setFormError(t("maintenance.photoFailed"));
    }
  }

  async function submit(): Promise<void> {
    Keyboard.dismiss();
    if (submitting) {
      return;
    }
    if (title.trim().length === 0 || description.trim().length === 0) {
      setFormError(t("maintenance.required"));
      return;
    }

    const userId = session?.user.id;
    if (!userId) {
      setFormError(t("common.sessionExpired"));
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const leaseResult = await getWithAuth<{ lease: { organizationId?: string } | null }>("/api/mobile/lease");
      const organizationId = leaseResult.success ? leaseResult.data.lease?.organizationId : undefined;
      if (!organizationId) {
        setFormError(leaseResult.success ? t("home.noLeaseLinked") : leaseResult.error);
        return;
      }
      const nextPhotos = [...photos];
      const photoUrls: string[] = [];
      for (let index = 0; index < nextPhotos.length; index += 1) {
        const photo = nextPhotos[index];
        const uploadedPath = photo.uploadedPath
          ?? await uploadMaintenancePhoto(photo.uri, organizationId, userId, photo.mimeType);
        nextPhotos[index] = { ...photo, uploadedPath };
        setPhotos([...nextPhotos]);
        photoUrls.push(uploadedPath);
      }

      const result = await postWithAuth<MaintenanceRequestView>("/api/mobile/maintenance", {
        title: title.trim(),
        description: description.trim(),
        priority,
        photoUrls
      });
      if (!result.success) {
        setFormError(result.error);
        return;
      }

      setTitle("");
      setDescription("");
      setPriority("medium");
      setPhotos([]);
      setComposing(false);
      invalidateQueryCache(userId, "/api/mobile/maintenance");
      invalidateQueryCache(userId, "maintenance");
      await refresh();
      router.push(`/maintenance/${result.data.id}`);
    } catch {
      setFormError(t("maintenance.uploadFailed"));
    } finally {
      setSubmitting(false);
    }
  }

  async function cancelCompose(): Promise<void> {
    Keyboard.dismiss();
    const uploadedPaths = photos.flatMap((photo) => photo.uploadedPath ? [photo.uploadedPath] : []);
    setTitle("");
    setDescription("");
    setPriority("medium");
    setPhotos([]);
    setFormError(null);
    setComposing(false);
    await deleteMaintenancePhotos(uploadedPaths);
  }

  return (
    <ScreenShell title={t("maintenance.title")}>
      <PageHeader title={t("maintenance.title")} onBack={goBackOrHome} />
      {isLoading ? <ScreenLoader /> : error && !hasData ? (
        <View style={styles.content}>
          <ErrorState offline={isOffline} error={error} onRetry={() => { void reload(); }} />
        </View>
      ) : (
        <KeyboardForm
          contentContainerStyle={styles.content}
          refreshControl={<ScreenRefreshControl refreshing={isRefreshing} onRefresh={() => { void refresh(); }} />}
        >
          <Text style={styles.subtitle}>{t("maintenance.subtitle")}</Text>
          {error && hasData ? <RefreshErrorBanner message={error} onRetry={() => { void refresh(); }} /> : null}
          {!error && requests.length === 0 && !composing ? (
            <EmptyState
              icon="construct-outline"
              title={t("maintenance.emptyTitle")}
              body={t("maintenance.emptyBody")}
              actionLabel={t("maintenance.newRequest")}
              onAction={() => { setComposing(true); }}
            />
          ) : null}
          {requests.map((request) => (
            <Pressable
              key={request.id}
              style={styles.card}
              onPress={() => { router.push(`/maintenance/${request.id}`); }}
            >
              <Text style={styles.cardTitle}>{request.title}</Text>
              <Text style={styles.meta}>
                {t(`maintenance.priority.${request.priority}`)} · {t(`maintenance.status.${request.status}`)}
              </Text>
            </Pressable>
          ))}

          {!composing && requests.length > 0 ? (
            <AppButton label={t("maintenance.newRequest")} onPress={() => { setComposing(true); }} />
          ) : null}

          {composing ? (
            <View style={styles.form}>
              <FormInput
                accessibilityLabel={t("maintenance.titlePlaceholder")}
                value={title}
                onChangeText={setTitle}
                placeholder={t("maintenance.titlePlaceholder")}
                placeholderTextColor={colors.textFaint}
                style={styles.input}
              />
              <FormInput
                accessibilityLabel={t("maintenance.descriptionPlaceholder")}
                value={description}
                onChangeText={setDescription}
                placeholder={t("maintenance.descriptionPlaceholder")}
                placeholderTextColor={colors.textFaint}
                style={[styles.input, styles.multiline]}
                multiline
              />
              <View style={styles.priorities}>
                {PRIORITIES.map((value) => (
                  <Pressable
                    key={value}
                    onPress={() => { Keyboard.dismiss(); setPriority(value); }}
                    style={[styles.chip, priority === value ? styles.chipActive : null]}
                  >
                    <Text style={[styles.chipText, priority === value ? styles.chipTextActive : null]}>
                      {t(`maintenance.priority.${value}`)}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.photoRow}>
                {photos.map((photo) => (
                  <Image key={photo.uri} source={{ uri: photo.uri }} style={styles.thumb} />
                ))}
              </View>
              <View style={styles.photoActions}>
                <AppButton
                  variant="secondary"
                  label={t("maintenance.addPhoto")}
                  icon={<Ionicons name="images-outline" size={18} color={colors.brand} />}
                  onPress={() => { void addPhoto(false); }}
                  style={styles.photoButton}
                />
                <AppButton
                  variant="secondary"
                  label={t("maintenance.takePhoto")}
                  icon={<Ionicons name="camera-outline" size={18} color={colors.brand} />}
                  onPress={() => { void addPhoto(true); }}
                  style={styles.photoButton}
                />
              </View>
              {formError ? <Text style={styles.error}>{formError}</Text> : null}
              <AppButton
                label={t("maintenance.send")}
                pending={submitting}
                onPress={() => { void submit(); }}
              />
              <Pressable disabled={submitting} onPress={() => { void cancelCompose(); }}>
                <Text style={styles.cancel}>{t("common.cancel")}</Text>
              </Pressable>
            </View>
          ) : null}
        </KeyboardForm>
      )}
    </ScreenShell>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 40, gap: 12 },
    subtitle: { color: colors.textMuted, fontSize: fontSize.secondary },
    card: {
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: 14,
      gap: 4
    },
    cardTitle: { color: colors.text, fontSize: fontSize.title, fontWeight: fontWeight.bold },
    meta: { color: colors.textMuted, fontSize: fontSize.secondary },
    form: { gap: 10 },
    input: {
      borderWidth: 1,
      borderColor: colors.inputBorder,
      backgroundColor: colors.inputBg,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 12,
      color: colors.text,
      fontSize: fontSize.secondary
    },
    multiline: { minHeight: 110, maxHeight: 160, textAlignVertical: "top" },
    priorities: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    chip: {
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 12,
      paddingVertical: 6
    },
    chipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
    chipText: { color: colors.text, fontSize: fontSize.caption },
    chipTextActive: { color: colors.onBrand },
    photoRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    thumb: { width: 64, height: 64, borderRadius: 10, backgroundColor: colors.surfaceMuted },
    photoActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    photoButton: { flexGrow: 1 },
    primary: {
      alignItems: "center",
      borderRadius: 12,
      backgroundColor: colors.brand,
      paddingVertical: 12
    },
    primaryText: { color: colors.onBrand, fontWeight: fontWeight.bold },
    cancel: { textAlign: "center", color: colors.textMuted, paddingVertical: 8 },
    error: { color: colors.danger, fontSize: fontSize.secondary }
  });
}
