import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { env } from "./env";
import { createSessionStorage } from "./session-storage";

const storageKey = `sb-${new URL(env.supabaseUrl).hostname.split(".")[0]}-auth-token`;
const options = {
  keychainService: "hhousing.monespace.session",
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY
};
const nativeStore = {
  getItem: (key: string) => SecureStore.getItemAsync(key, options),
  setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value, options),
  removeItem: (key: string) => SecureStore.deleteItemAsync(key, options)
};
const webStore = {
  getItem: (key: string) => AsyncStorage.getItem(key),
  setItem: (key: string, value: string) => AsyncStorage.setItem(key, value),
  removeItem: (key: string) => AsyncStorage.removeItem(key)
};
const storage = createSessionStorage(Platform.OS === "web" ? webStore : nativeStore, AsyncStorage);

export const supabase = createClient(env.supabaseUrl, env.supabasePublishableKey, {
  auth: {
    storage,
    storageKey,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false
  },
  global: {
    fetch: async (url, init) => {
      if (init?.signal) return fetch(url, init);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20_000);
      try {
        return await fetch(url, { ...init, signal: controller.signal });
      } finally {
        clearTimeout(timer);
      }
    }
  }
});

export async function clearLocalSession(): Promise<void> {
  await Promise.all([storageKey, `${storageKey}-code-verifier`, `${storageKey}-user`]
    .map((key) => storage.removeItem(key)));
}
