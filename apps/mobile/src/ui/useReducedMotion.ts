import { useSyncExternalStore } from "react";
import { AccessibilityInfo, Platform } from "react-native";

const listeners = new Set<() => void>();
const media =
  Platform.OS === "web" && typeof window !== "undefined"
    ? window.matchMedia?.("(prefers-reduced-motion: reduce)")
    : undefined;
let reduced = true;
let stop: (() => void) | undefined;

function snapshot() {
  if (Platform.OS === "web") return media?.matches ?? false;
  return reduced;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    let current = true;
    function update(value: boolean) {
      reduced = value;
      for (const notify of listeners) notify();
    }
    if (Platform.OS === "web") {
      function change() {
        update(media?.matches ?? false);
      }
      media?.addEventListener("change", change);
      stop = () => media?.removeEventListener("change", change);
    } else {
      void AccessibilityInfo.isReduceMotionEnabled()
        .then((value) => {
          if (current) update(value);
        })
        .catch(() => {});
      const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (value) => {
        current = false;
        update(value);
      });
      stop = () => {
        current = false;
        subscription.remove();
        reduced = true;
      };
    }
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) stop?.();
  };
}

/** Share one system listener across lists. Stay still until native reports its preference. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, snapshot, () => true);
}
