import { useEffect, useRef, useState, type ReactNode } from "react";
import { useColorScheme } from "react-native";

import {
  APPEARANCE_STORAGE_KEY,
  defaultAppearance,
  parseAppearance,
  serializeAppearance,
  type AppearancePreference,
} from "./appearance";
import { loadAppearance, readCachedAppearance, saveAppearance } from "./appearanceStore";
import { createTheme } from "./theme";
import { ThemeContext } from "./themeContext";

/** Applies the saved colour theme and light, dark, or system appearance. */
export function ThemeProvider(props: { readonly children: ReactNode }) {
  const system = useColorScheme() === "dark" ? "dark" : "light";
  const [preference, setPreferenceState] = useState<AppearancePreference>(
    () => readCachedAppearance() ?? defaultAppearance,
  );
  const preferenceRef = useRef(preference);

  useEffect(() => {
    let active = true;
    const snapshot = serializeAppearance(preferenceRef.current);
    void loadAppearance().then((stored) => {
      if (!active) return;
      if (serializeAppearance(preferenceRef.current) !== snapshot) return;
      preferenceRef.current = stored;
      setPreferenceState(stored);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    function onStorage(event: StorageEvent) {
      if (event.key !== APPEARANCE_STORAGE_KEY || event.newValue === null) return;
      const next = parseAppearance(event.newValue);
      preferenceRef.current = next;
      setPreferenceState(next);
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  function setPreference(next: AppearancePreference) {
    preferenceRef.current = next;
    setPreferenceState(next);
    return saveAppearance(next);
  }

  const scheme = preference.mode === "system" ? system : preference.mode;
  const theme = createTheme(scheme, preference.accent);

  return (
    <ThemeContext.Provider value={{ theme, preference, setPreference }}>
      {props.children}
    </ThemeContext.Provider>
  );
}
