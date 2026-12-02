import { createContext } from "react";

import type { AppearancePreference } from "./appearance";
import type { Theme } from "./theme";

export type ThemeController = {
  readonly theme: Theme;
  readonly preference: AppearancePreference;
  readonly setPreference: (preference: AppearancePreference) => Promise<void>;
};

export const ThemeContext = createContext<ThemeController | null>(null);
