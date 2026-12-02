import { isAccentId, type AccentId } from "./accents";

/** Device-local key. Theme choice is not part of the workspace log. */
export const APPEARANCE_STORAGE_KEY = "yatma.appearance";

export type AppearanceMode = "system" | "light" | "dark";

export type AppearancePreference = {
  readonly mode: AppearanceMode;
  readonly accent: AccentId;
};

export const defaultAppearance: AppearancePreference = {
  mode: "system",
  accent: "pine",
};

const modes = new Set<AppearanceMode>(["system", "light", "dark"]);

/** Accept a stored theme payload and drop anything that is not a known mode or colour. */
export function parseAppearance(raw: string | null | undefined): AppearancePreference {
  if (!raw) return defaultAppearance;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return defaultAppearance;
    const record = value as { readonly mode?: unknown; readonly accent?: unknown };
    return {
      mode:
        typeof record.mode === "string" && modes.has(record.mode as AppearanceMode)
          ? (record.mode as AppearanceMode)
          : defaultAppearance.mode,
      accent: isAccentId(record.accent) ? record.accent : defaultAppearance.accent,
    };
  } catch {
    return defaultAppearance;
  }
}

export function serializeAppearance(preference: AppearancePreference): string {
  return JSON.stringify({ mode: preference.mode, accent: preference.accent });
}
