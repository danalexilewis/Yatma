import { accentById } from "./accents";
import { parseAppearance, serializeAppearance } from "./appearance";
import { expect, it, vi } from "vite-plus/test";

vi.mock("react-native", () => ({
  useColorScheme: () => "light",
  Platform: { OS: "web" },
}));

import { createTheme } from "./theme";

it("keeps pine as the default accent", () => {
  const theme = createTheme("light");
  expect(theme.accent).toBe("pine");
  expect(theme.colors.pine).toBe(accentById("pine").light);
  expect(theme.colors.inbox).toBe(theme.colors.pine);
  expect(theme.colors.canvas).toBe("#FFFFFF");
});

it("uses the dark accent and a lifted surface", () => {
  const theme = createTheme("dark", "ocean");
  expect(theme.scheme).toBe("dark");
  expect(theme.colors.pine).toBe(accentById("ocean").dark);
  expect(theme.colors.onPine).toBe(accentById("ocean").onDark);
  expect(theme.colors.surface).not.toBe(theme.colors.canvas);
});

it("keeps amber labels dark on the accent", () => {
  expect(createTheme("light", "amber").colors.onPine).toBe(accentById("amber").onLight);
});

it("round-trips a theme preference and drops unknown values", () => {
  const raw = serializeAppearance({ mode: "dark", accent: "rose" });
  expect(parseAppearance(raw)).toEqual({ mode: "dark", accent: "rose" });
  expect(parseAppearance('{"mode":"sepia","accent":"lime"}')).toEqual({
    mode: "system",
    accent: "pine",
  });
  expect(parseAppearance("not json")).toEqual({ mode: "system", accent: "pine" });
  expect(parseAppearance(null)).toEqual({ mode: "system", accent: "pine" });
});
