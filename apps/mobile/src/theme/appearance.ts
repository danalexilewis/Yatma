import { isAccentId, type AccentId } from "./accents";

/** Device-local key. Theme choice is not part of the workspace log. */
export const APPEARANCE_STORAGE_KEY = "yatma.appearance";

export type AppearanceMode = "system" | "light" | "dark";

/** Match the current accent, keep neutral surfaces, or pin a named palette. */
export type SurfacePreference = "match" | "neutral" | AccentId;

export type AppearancePreference = {
  readonly assistantName?: string;
  readonly mode: AppearanceMode;
  readonly accent: AccentId;
  readonly surface: SurfacePreference;
};

export const defaultAppearance: AppearancePreference = {
  mode: "system",
  accent: "pine",
  surface: "match",
};

const modes = new Set<AppearanceMode>(["system", "light", "dark"]);

/** Read older accent-only preferences in matching mode and validate saved choices. */
export function parseAppearance(raw: string | null | undefined): AppearancePreference {
  if (!raw) return defaultAppearance;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return defaultAppearance;
    const record = value as {
      readonly assistantName?: unknown;
      readonly mode?: unknown;
      readonly accent?: unknown;
      readonly surface?: unknown;
    };
    return {
      ...(typeof record.assistantName === "string" && record.assistantName.trim()
        ? { assistantName: record.assistantName.trim().slice(0, 32) }
        : {}),
      mode:
        typeof record.mode === "string" && modes.has(record.mode as AppearanceMode)
          ? (record.mode as AppearanceMode)
          : defaultAppearance.mode,
      accent: isAccentId(record.accent) ? record.accent : defaultAppearance.accent,
      surface:
        record.surface === "neutral" || isAccentId(record.surface)
          ? record.surface
          : defaultAppearance.surface,
    };
  } catch {
    return defaultAppearance;
  }
}

export function serializeAppearance(preference: AppearancePreference): string {
  return JSON.stringify({
    assistantName: preference.assistantName,
    mode: preference.mode,
    accent: preference.accent,
    surface: preference.surface,
  });
}
