import { Platform } from "react-native";

// React Native Web forwards dataSet to the DOM. Keep these hints off native views.
function hint(focus: string) {
  return Platform.OS === "web" ? { dataSet: { focus } } : {};
}

/** Match the focus indicator to the visible control when its hit area or field is composite. */
export const focus = {
  frame: hint("frame"),
  mark: hint("mark"),
  label: hint("label"),
  underline: hint("underline"),
  inset: hint("inset"),
  chrome: hint("chrome"),
  primary: hint("primary"),
  scene: hint("scene"),
} as const;
