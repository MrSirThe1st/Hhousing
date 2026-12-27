import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { env } from "./env";
import { createSessionStorage } from "./session-storage";

const storageKey = `sb-${new URL(env.supabaseUrl).hostname.split(".")[0]}-auth-token`;
const options = {
  keychainService: "hhousing.monespace.session",
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY
};
const storage = createSessionStorage({
  getItem: (key) => SecureStore.getItemAsync(key, options),
  setItem: (key, value) => SecureStore.setItemAsync(key, value, options),
  removeItem: (key) => SecureStore.deleteItemAsync(key, options)
}, AsyncStorage);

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
