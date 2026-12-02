import { useContext } from "react";
import { useColorScheme } from "react-native";

import { accentById, type AccentId } from "./accents";
import { defaultAppearance } from "./appearance";
import { ThemeContext, type ThemeController } from "./themeContext";

/** Named palette for one appearance. `pine` is the active theme colour. */
export type ThemeColors = {
  readonly canvas: string;
  readonly chrome: string;
  readonly surface: string;
  readonly wash: string;
  readonly ink: string;
  readonly muted: string;
  readonly pine: string;
  readonly pineSoft: string;
  readonly line: string;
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

type NeutralColors = Omit<ThemeColors, "pine" | "pineSoft" | "onPine" | "inbox">;

const lightNeutrals: NeutralColors = {
  canvas: "#FFFFFF",
  chrome: "#F3F4F6",
  surface: "#FFFFFF",
  wash: "#F0F1F4",
  ink: "#17181C",
  muted: "#6B7280",
  line: "#E6E8EE",
  danger: "#D14343",
  do: "#D14343",
  schedule: "#2F6FED",
  delegate: "#B7791F",
  eliminate: "#6B7280",
  overlay: "rgba(17, 18, 22, 0.48)",
};

const darkNeutrals: NeutralColors = {
  canvas: "#121316",
  chrome: "#0C0D10",
  surface: "#1C1E22",
  wash: "#26282E",
  ink: "#F4F5F7",
  muted: "#9AA1AB",
  line: "#2C2F36",
  danger: "#F07178",
  do: "#F07178",
  schedule: "#8EB0FF",
  delegate: "#E7B008",
  eliminate: "#9AA1AB",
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

/** Build a full theme for light or dark and a chosen accent. */
export function createTheme(scheme: "light" | "dark", accentId: AccentId = "pine"): Theme {
  const accent = accentById(accentId);
  const color = scheme === "dark" ? accent.dark : accent.light;
  return {
    scheme,
    accent: accent.id,
    colors: {
      ...(scheme === "dark" ? darkNeutrals : lightNeutrals),
      pine: color,
      pineSoft: withAlpha(color, scheme === "dark" ? 0.2 : 0.12),
      onPine: scheme === "dark" ? accent.onDark : accent.onLight,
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
    theme: createTheme(system, "pine"),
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
