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
let pendingNativeSave = Promise.resolve();

function webStorage(): Storage | null {
  if (Platform.OS !== "web" || typeof localStorage === "undefined") return null;
  return localStorage;
}

/** Synchronous theme, used so the first paint can match the last choice on web. */
export function readCachedAppearance(): AppearancePreference | null {
  try {
    const raw = webStorage()?.getItem(APPEARANCE_STORAGE_KEY);
    return raw ? parseAppearance(raw) : memory;
  } catch {
    return memory;
  }
}

/** Read the device theme. Web uses localStorage; native uses the keychain-backed store. */
export async function loadAppearance(): Promise<AppearancePreference> {
  const cached = readCachedAppearance();
  if (cached && Platform.OS === "web") return cached;
  const snapshot = memory;
  try {
    const raw =
      Platform.OS === "web"
        ? (webStorage()?.getItem(APPEARANCE_STORAGE_KEY) ?? null)
        : await SecureStore.getItemAsync(APPEARANCE_STORAGE_KEY);
    const preference = parseAppearance(raw);
    if (memory === snapshot) memory = preference;
    return memory ?? preference;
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
  const write = pendingNativeSave.then(() => SecureStore.setItemAsync(APPEARANCE_STORAGE_KEY, raw));
  pendingNativeSave = write.catch(() => {});
  await write;
}
