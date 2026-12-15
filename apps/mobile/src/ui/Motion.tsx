import { useLayoutEffect, useRef, useState } from "react";
import { Animated, Easing, I18nManager, Platform, View, type ViewProps } from "react-native";

import { radius } from "./geometry";
import { useReducedMotion } from "./useReducedMotion";

const driver = { useNativeDriver: Platform.OS !== "web", isInteraction: false };
const easeOut = Easing.bezier(0.2, 0.8, 0.25, 1);

function rebound(value: Animated.Value) {
  return Animated.spring(value, { ...driver, toValue: 1, stiffness: 460, damping: 20, mass: 0.8 });
}

/** Compress only the glyph. The hit target never moves or waits for the spring. */
export function usePressScale() {
  const reduced = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));
  useLayoutEffect(() => {
    if (reduced) scale.setValue(1);
    return () => scale.stopAnimation();
  }, [reduced, scale]);
  return {
    scale,
    onPressIn() {
      if (!reduced) scale.setValue(0.84);
    },
    onPressOut() {
      if (!reduced) rebound(scale).start();
    },
  };
}

/** Play once on selection, never on mount, list hydration or a change in motion settings. */
export function SpringMark({
  active,
  style,
  tab,
  ...props
}: ViewProps & {
  active: boolean;
  tab?: boolean;
}) {
  const reduced = useReducedMotion();
  const previous = useRef(active);
  const [progress] = useState(() => new Animated.Value(1));
  useLayoutEffect(() => {
    const selected = active && !previous.current;
    previous.current = active;
    if (!selected || reduced) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    const animation = rebound(progress);
    animation.start();
    return () => animation.stop();
  }, [active, reduced, progress]);
  const [transform] = useState(() => [
    tab
      ? {
          translateY: progress.interpolate({
            inputRange: [0, 0.55, 1],
            outputRange: [1, -3, 0],
            extrapolate: "clamp",
          }),
        }
      : { rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ["-12deg", "0deg"] }) },
    { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [tab ? 0.84 : 0.68, 1] }) },
  ]);
  return <Animated.View {...props} style={[style, { transform }]} />;
}

/** Short entrance for an explicitly opened panel. Layout and focus are available immediately. */
export function LiftIn({ style, ...props }: ViewProps) {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(reduced ? 1 : 0));
  useLayoutEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return;
    }
    const animation = Animated.timing(progress, {
      ...driver,
      toValue: 1,
      duration: 190,
      easing: easeOut,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, reduced]);
  return (
    <Animated.View
      {...props}
      style={[
        style,
        {
          opacity: progress,
          transform: [
            { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) },
          ],
        },
      ]}
    />
  );
}

/** Slide the fill inside its clipped track without reflowing the timer or the review list. */
export function TimeBar({
  fraction,
  track,
  fill,
  height,
}: {
  fraction: number;
  track: string;
  fill: string;
  height: number;
}) {
  const reduced = useReducedMotion();
  const target = Math.min(1, Math.max(0, fraction));
  const [width, setWidth] = useState(0);
  const [progress] = useState(() => new Animated.Value(target));
  useLayoutEffect(() => {
    if (reduced) {
      progress.setValue(target);
      return;
    }
    const animation = Animated.timing(progress, {
      ...driver,
      toValue: target,
      duration: 250,
      easing: easeOut,
    });
    animation.start();
    return () => animation.stop();
  }, [target, progress, reduced]);
  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [I18nManager.isRTL ? width : -width, 0],
  });
  return (
    <View
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{ height, borderRadius: radius.round, overflow: "hidden", backgroundColor: track }}
    >
      <Animated.View
        style={{
          flex: 1,
          opacity: width ? 1 : 0,
          borderRadius: radius.round,
          backgroundColor: fill,
          transform: [{ translateX }],
        }}
      />
    </View>
  );
}
