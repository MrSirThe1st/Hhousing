import { FormInput, KeyboardForm } from "@/components/keyboard-form";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Image,
  Pressable,
  RefreshControl,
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
import { useAuth } from "@/contexts/auth-context";
import { getWithAuth, postWithAuth } from "@/lib/api-client";
import { uploadMaintenancePhoto } from "@/lib/upload-maintenance-photo";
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
};

const PRIORITIES: Priority[] = ["low", "medium", "high", "urgent"];

export default function MaintenanceScreen(): React.ReactElement {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { session } = useAuth();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [requests, setRequests] = useState<MaintenanceRequestView[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);
  const [composing, setComposing] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<Priority>("medium");
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async (refresh = false): Promise<void> => {
    if (refresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setError(null);
    setIsOffline(false);
    try {
      const result = await getWithAuth<{ requests: MaintenanceRequestView[] }>("/api/mobile/maintenance");
      if (!result.success) {
        if (result.code === "NETWORK_ERROR") {
          setIsOffline(true);
        }
        setError(result.code === "NETWORK_ERROR" ? t("common.offline") : result.error);
        return;
      }
      setRequests(result.data.requests);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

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
      const photoUrls: string[] = [];
      for (const photo of photos) {
        photoUrls.push(await uploadMaintenancePhoto(photo.uri, organizationId, userId, photo.mimeType));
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
      router.push(`/(tabs)/maintenance/${result.data.id}`);
    } catch {
      setFormError(t("maintenance.uploadFailed"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScreenShell title={t("maintenance.title")}>
      <PageHeader title={t("maintenance.title")} onBack={() => { router.back(); }} />
      {isLoading ? <ScreenLoader /> : (
        <KeyboardForm
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={() => { void load(true); }} tintColor={colors.brand} />}
        >
          <Text style={styles.subtitle}>{t("maintenance.subtitle")}</Text>
          {error ? <ErrorState offline={isOffline} error={error} onRetry={() => { void load(); }} /> : null}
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
              onPress={() => { router.push(`/(tabs)/maintenance/${request.id}`); }}
            >
              <Text style={styles.cardTitle}>{request.title}</Text>
              <Text style={styles.meta}>
                {t(`maintenance.priority.${request.priority}`)} · {t(`maintenance.status.${request.status}`)}
              </Text>
            </Pressable>
          ))}

          {!composing && requests.length > 0 ? (
            <Pressable style={styles.primary} onPress={() => { setComposing(true); }}>
              <Text style={styles.primaryText}>{t("maintenance.newRequest")}</Text>
            </Pressable>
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
                <Pressable style={styles.secondary} onPress={() => { void addPhoto(false); }}>
                  <Ionicons name="images-outline" size={18} color={colors.brand} />
                  <Text style={styles.secondaryText}>{t("maintenance.addPhoto")}</Text>
                </Pressable>
                <Pressable style={styles.secondary} onPress={() => { void addPhoto(true); }}>
                  <Ionicons name="camera-outline" size={18} color={colors.brand} />
                  <Text style={styles.secondaryText}>{t("maintenance.takePhoto")}</Text>
                </Pressable>
              </View>
              {formError ? <Text style={styles.error}>{formError}</Text> : null}
              <Pressable style={styles.primary} disabled={submitting} onPress={() => { void submit(); }}>
                <Text style={styles.primaryText}>{submitting ? t("common.inProgress") : t("maintenance.send")}</Text>
              </Pressable>
              <Pressable onPress={() => { Keyboard.dismiss(); setComposing(false); }}>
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
    content: { paddingBottom: 40, gap: 12 },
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
    secondary: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 12,
      paddingVertical: 8
    },
    secondaryText: { color: colors.brand, fontWeight: fontWeight.semibold, fontSize: fontSize.secondary },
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
