import { useContext } from "react";
import { useColorScheme } from "react-native";

import { accentById, type AccentId } from "./accents";
import { defaultAppearance, type SurfacePreference } from "./appearance";
import { ThemeContext, type ThemeController } from "./themeContext";

/** Named palette for one appearance. `pine` is the active theme colour. */
export type ThemeColors = {
  readonly canvas: string;
  readonly chrome: string;
  readonly chromeInk: string;
  readonly chromeMuted: string;
  readonly chromeHover: string;
  readonly chromeActive: string;
  readonly chromeLine: string;
  readonly surface: string;
  readonly wash: string;
  readonly ink: string;
  readonly muted: string;
  readonly pine: string;
  readonly pineSoft: string;
  readonly line: string;
  readonly inputBorder: string;
  readonly danger: string;
  readonly do: string;
  readonly schedule: string;
  readonly delegate: string;
  readonly eliminate: string;
  readonly inbox: string;
  readonly onPine: string;
  readonly overlay: string;
};

export type Theme = {
  readonly scheme: "light" | "dark";
  readonly accent: AccentId;
  readonly surface: SurfacePreference;
  readonly colors: ThemeColors;
  readonly type: {
    readonly title: number;
    readonly row: number;
    readonly composer: number;
    readonly meta: number;
  };
  readonly space: {
    readonly screenX: number;
    readonly rowY: number;
    readonly gap: number;
  };
  readonly touch: number;
};

type NeutralColors = Omit<
  ThemeColors,
  | "pine"
  | "pineSoft"
  | "onPine"
  | "inbox"
  | "chromeInk"
  | "chromeMuted"
  | "chromeHover"
  | "chromeActive"
  | "chromeLine"
>;

const lightNeutrals: NeutralColors = {
  canvas: "#FFFFFF",
  chrome: "#F3F4F6",
  surface: "#FFFFFF",
  wash: "#F0F1F4",
  ink: "#17181C",
  muted: "#4A5260",
  line: "#E6E8EE",
  inputBorder: "#818894",
  danger: "#A42F33",
  do: "#A42F33",
  schedule: "#2255A7",
  delegate: "#80450D",
  eliminate: "#4A5260",
  overlay: "rgba(17, 18, 22, 0.48)",
};

const darkNeutrals: NeutralColors = {
  canvas: "#121316",
  chrome: "#0C0D10",
  surface: "#1C1E22",
  wash: "#26282E",
  ink: "#F4F5F7",
  muted: "#BBC3D1",
  line: "#2C2F36",
  inputBorder: "#828B99",
  danger: "#FF9198",
  do: "#FF9198",
  schedule: "#9EC1FF",
  delegate: "#E7B008",
  eliminate: "#BBC3D1",
  overlay: "rgba(0, 0, 0, 0.62)",
};

const type = {
  title: 30,
  row: 16,
  composer: 16,
  meta: 12,
} as const;

const space = {
  screenX: 20,
  rowY: 12,
  gap: 8,
} as const;

/** Mix a hex colour into an rgba string for soft fills. */
export function withAlpha(hex: string, alpha: number): string {
  const normalized = hex.replace("#", "");
  const value =
    normalized.length === 3
      ? normalized
          .split("")
          .map((character) => character + character)
          .join("")
      : normalized;
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function tintSurface(base: string, tint: string, amount: number): string {
  const channels = [1, 3, 5].map((offset) => {
    const from = Number.parseInt(base.slice(offset, offset + 2), 16);
    const to = Number.parseInt(tint.slice(offset, offset + 2), 16);
    return Math.round(from + (to - from) * amount)
      .toString(16)
      .padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

/** Build the interface palette from independently chosen accent and surface preferences. */
export function createTheme(
  scheme: Theme["scheme"],
  accentId: AccentId = defaultAppearance.accent,
  surface: SurfacePreference = defaultAppearance.surface,
): Theme {
  const accent = accentById(accentId);
  const dark = scheme === "dark";
  const color = accent[scheme];
  const base = dark ? darkNeutrals : lightNeutrals;
  const palette =
    surface === "neutral" ? null : accentById(surface === "match" ? accent.id : surface);
  const tint = palette?.[scheme];
  const chrome = palette
    ? tintSurface(palette.light, dark ? "#353B43" : "#5C616B", 0.6)
    : base.chrome;
  const backgrounds = tint
    ? {
        ...base,
        canvas: tintSurface(base.canvas, tint, dark ? 0.035 : 0.025),
        surface: tintSurface(base.surface, tint, dark ? 0.045 : 0.01),
        wash: tintSurface(base.wash, tint, dark ? 0.045 : 0.035),
        line: tintSurface(base.line, tint, dark ? 0.07 : 0.055),
      }
    : base;
  return {
    scheme,
    accent: accent.id,
    surface,
    colors: {
      ...backgrounds,
      chrome,
      chromeInk: palette ? "#FFFFFF" : base.ink,
      chromeMuted: palette ? tintSurface(chrome, "#FFFFFF", 0.9) : base.muted,
      chromeHover: palette ? tintSurface(chrome, "#FFFFFF", 0.06) : base.wash,
      chromeActive: palette ? tintSurface(chrome, "#FFFFFF", 0.12) : base.line,
      chromeLine: palette ? tintSurface(chrome, "#FFFFFF", 0.24) : base.line,
      pine: color,
      pineSoft: withAlpha(color, dark ? 0.12 : 0.07),
      onPine: dark ? accent.onDark : accent.onLight,
      inbox: color,
    },
    type,
    space,
    touch: 44,
  };
}

/** Resolve the active theme. Outside the provider this follows the system in Pine. */
export function useTheme(): Theme {
  return useAppearance().theme;
}

/** Read and update the saved theme. Outside the provider, updates are ignored. */
export function useAppearance(): ThemeController {
  const system = useColorScheme() === "dark" ? "dark" : "light";
  const controller = useContext(ThemeContext);
  if (controller) return controller;
  return {
    theme: createTheme(system),
    preference: defaultAppearance,
    setPreference: async () => {},
  };
}

/** Quadrant → theme color. */
export function quadrantColor(
  theme: Theme,
  quadrant: "do" | "schedule" | "delegate" | "eliminate" | "inbox" | null | undefined,
): string {
  if (quadrant === "do") return theme.colors.do;
  if (quadrant === "schedule") return theme.colors.schedule;
  if (quadrant === "delegate") return theme.colors.delegate;
  if (quadrant === "eliminate") return theme.colors.eliminate;
  return theme.colors.inbox;
}

/** The device-local display name used in navigation and the conversation. */
export function useAssistantName() {
  return useAppearance().preference.assistantName?.trim() || "Cogsworth";
}
