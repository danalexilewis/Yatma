import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import {
  APPEARANCE_STORAGE_KEY,
  defaultAppearance,
  parseAppearance,
  serializeAppearance,
  type AppearancePreference,
} from "./appearance";

let memory: AppearancePreference | null = null;

function webStorage(): Storage | null {
  if (Platform.OS !== "web" || typeof localStorage === "undefined") return null;
  return localStorage;
}

/** Synchronous theme, used so the first paint can match the last choice on web. */
export function readCachedAppearance(): AppearancePreference | null {
  if (memory) return memory;
  const raw = webStorage()?.getItem(APPEARANCE_STORAGE_KEY);
  if (!raw) return null;
  memory = parseAppearance(raw);
  return memory;
}

/** Read the device theme. Web uses localStorage; native uses the keychain-backed store. */
export async function loadAppearance(): Promise<AppearancePreference> {
  const cached = readCachedAppearance();
  if (cached && Platform.OS === "web") return cached;
  try {
    const raw =
      Platform.OS === "web"
        ? (webStorage()?.getItem(APPEARANCE_STORAGE_KEY) ?? null)
        : await SecureStore.getItemAsync(APPEARANCE_STORAGE_KEY);
    const preference = parseAppearance(raw);
    memory = preference;
    return preference;
  } catch {
    return memory ?? defaultAppearance;
  }
}

/** Remember the theme for this session and on the device. */
export async function saveAppearance(preference: AppearancePreference): Promise<void> {
  memory = preference;
  const raw = serializeAppearance(preference);
  const storage = webStorage();
  if (storage) {
    storage.setItem(APPEARANCE_STORAGE_KEY, raw);
    return;
  }
  await SecureStore.setItemAsync(APPEARANCE_STORAGE_KEY, raw);
}
