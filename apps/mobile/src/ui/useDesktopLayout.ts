import { useSyncExternalStore } from "react";
import { Platform, useWindowDimensions } from "react-native";

const pointer =
  Platform.OS === "web" && typeof window !== "undefined"
    ? window.matchMedia?.("(hover: hover) and (pointer: fine)")
    : undefined;

function subscribe(listener: () => void) {
  pointer?.addEventListener("change", listener);
  return () => pointer?.removeEventListener("change", listener);
}

function canHover() {
  return pointer?.matches ?? false;
}

/** Keep tap controls on wide touchscreens, independently of how navigation is presented. */
export function useDesktopLayout(): boolean {
  const { width } = useWindowDimensions();
  const hover = useSyncExternalStore(subscribe, canHover, () => false);
  return hover && width >= 1000;
}
