import { useEffect, useState } from "react";
import { AccessibilityInfo, Platform } from "react-native";

/** Read the motion preference before the first paint so an entrance does not start and then restart. */
function readReducedMotion(): boolean {
  if (
    Platform.OS === "web" &&
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function"
  )
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return false;
}

/** Track the system motion preference for route-independent player transitions. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(readReducedMotion);
  useEffect(() => {
    let current = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (current) setReduced(value);
    });
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    const media =
      Platform.OS === "web" &&
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    function onMedia() {
      setReduced(media?.matches ?? false);
    }
    media?.addEventListener("change", onMedia);
    return () => {
      current = false;
      subscription.remove();
      media?.removeEventListener("change", onMedia);
    };
  }, []);
  return reduced;
}
