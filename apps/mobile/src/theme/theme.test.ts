import { accentById, accents } from "./accents";
import { defaultAppearance, parseAppearance, serializeAppearance } from "./appearance";
import { expect, it, vi } from "vite-plus/test";

vi.mock("react-native", () => ({
  useColorScheme: () => "light",
  Platform: { OS: "web" },
}));

import { createTheme } from "./theme";

it("matches surfaces to the accent by default", () => {
  const theme = createTheme("light");
  expect(theme.accent).toBe("pine");
  expect(theme.colors.pine).toBe(accentById("pine").light);
  expect(theme.colors.inbox).toBe(theme.colors.pine);
  expect(theme.colors).toEqual(createTheme("light", "pine", "pine").colors);
  expect(theme.colors.chrome).not.toBe(theme.colors.pine);
  expect(theme.colors.canvas).not.toBe("#FFFFFF");
});

it.each(["light", "dark"] as const)("keeps pinned surfaces independent in %s mode", (scheme) => {
  const { colors } = createTheme(scheme, "ocean", "rose");
  const otherAccent = createTheme(scheme, "pine", "rose").colors;
  const otherSurface = createTheme(scheme, "ocean", "teal").colors;
  expect(colors.pine).toBe(accentById("ocean")[scheme]);
  expect(colors.pine).toBe(otherSurface.pine);
  expect(colors.pineSoft).toBe(otherSurface.pineSoft);
  for (const key of ["chrome", "canvas", "surface", "wash", "line"] as const) {
    expect(colors[key]).toBe(otherAccent[key]);
    expect(colors[key]).not.toBe(otherSurface[key]);
  }
});

it("allows neutral surfaces with a named accent", () => {
  const { colors } = createTheme("light", "amber", "neutral");
  expect(colors.canvas).toBe("#FFFFFF");
  expect(colors.chrome).toBe("#F3F4F6");
  expect(colors.pine).toBe(accentById("amber").light);
});

function luminance(hex: string) {
  const weights = [0.2126, 0.7152, 0.0722];
  return weights.reduce((sum, weight, index) => {
    const offset = 1 + index * 2;
    const channel = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    const linear = channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    return sum + linear * weight;
  }, 0);
}

function contrast(foreground: string, background: string) {
  const front = luminance(foreground) + 0.05;
  const back = luminance(background) + 0.05;
  return Math.max(front, back) / Math.min(front, back);
}

it.each(["light", "dark"] as const)("keeps text and controls readable in %s mode", (scheme) => {
  for (const { id: accent } of accents) {
    for (const surface of ["neutral", ...accents.map(({ id }) => id)] as const) {
      const colors = createTheme(scheme, accent, surface).colors;
      for (const background of [colors.canvas, colors.surface, colors.wash]) {
        expect(contrast(colors.ink, background)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(colors.muted, background)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(colors.pine, background)).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(colors.onPine, colors.pine)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors.chromeInk, colors.chromeActive)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors.chromeMuted, colors.chromeHover)).toBeGreaterThanOrEqual(4.5);
    }
  }
});

it("round-trips separately chosen preferences, including neutral", () => {
  for (const surface of ["neutral", "match", "teal"] as const) {
    const preference = { mode: "dark", accent: "rose", surface } as const;
    expect(parseAppearance(serializeAppearance(preference))).toEqual(preference);
  }
});

it("upgrades accent-only preferences and ignores unknown values", () => {
  expect(parseAppearance('{"mode":"dark","accent":"rose"}')).toEqual({
    mode: "dark",
    accent: "rose",
    surface: "match",
  });
  expect(parseAppearance('{"mode":"sepia","accent":"lime","surface":"paper"}')).toEqual(
    defaultAppearance,
  );
  expect(parseAppearance("not json")).toEqual(defaultAppearance);
  expect(parseAppearance(null)).toEqual(defaultAppearance);
});
