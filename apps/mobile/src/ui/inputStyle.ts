import type { ThemeColors } from "../theme/theme";
import { radius, stroke } from "./geometry";

/** Keep field edges visible before focus, including on a matching surface. */
export function inputFrame(colors: ThemeColors) {
  return {
    borderWidth: stroke.outline,
    borderColor: colors.inputBorder,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  };
}

export function textField(colors: ThemeColors) {
  return {
    ...inputFrame(colors),
    color: colors.ink,
    minHeight: 44,
    minWidth: 0,
    paddingHorizontal: 12,
    paddingVertical: 8,
  };
}
