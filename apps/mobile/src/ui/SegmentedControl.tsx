import { useLayoutEffect, useState } from "react";
import { Animated, I18nManager, Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { useTheme } from "../theme/theme";
import { useReducedMotion } from "./useReducedMotion";
import { radius } from "./geometry";

type Segment = {
  readonly key: string;
  readonly label: string;
};

type SegmentedControlProps = {
  readonly segments: readonly Segment[];
  readonly value: string;
  readonly onChange: (key: string) => void;
};

/** Compact top segment control for project sections. */
export function SegmentedControl(props: SegmentedControlProps) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const index = props.segments.findIndex((item) => item.key === props.value);
  const [width, setWidth] = useState(0);
  const [position] = useState(() => new Animated.Value(index));
  useLayoutEffect(() => {
    if (reduced || index < 0) {
      position.setValue(index);
      return;
    }
    const slide = Animated.spring(position, {
      toValue: index,
      stiffness: 460,
      damping: 36,
      mass: 0.8,
      isInteraction: false,
      useNativeDriver: Platform.OS !== "web",
    });
    slide.start();
    return () => slide.stop();
  }, [index, position, reduced]);

  return (
    <View
      style={[
        styles.track,
        {
          backgroundColor: theme.colors.wash,
          marginHorizontal: theme.space.screenX,
        },
      ]}
    >
      {index >= 0 && width > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pill,
            {
              width,
              backgroundColor: theme.colors.surface,
              transform: [
                {
                  translateX: Animated.multiply(
                    position,
                    (I18nManager.isRTL ? -1 : 1) * (width + 2),
                  ),
                },
              ],
            },
          ]}
        />
      )}
      {props.segments.map((segment, i) => {
        const active = segment.key === props.value;
        return (
          <Pressable
            key={segment.key}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onLayout={i === 0 ? (event) => setWidth(event.nativeEvent.layout.width) : undefined}
            onPress={() => props.onChange(segment.key)}
            style={styles.segment}
          >
            <Text
              style={{
                color: active ? theme.colors.ink : theme.colors.muted,
                fontSize: 13,
                fontWeight: active ? "600" : "500",
              }}
              numberOfLines={1}
            >
              {segment.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: "row",
    borderRadius: radius.card,
    padding: 3,
    gap: 2,
  },
  pill: {
    position: "absolute",
    start: 3,
    top: 3,
    bottom: 3,
    borderRadius: radius.control,
    boxShadow: "0 1px 3px rgba(17, 18, 22, 0.12)",
  },
  segment: {
    minHeight: 44,
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.control,
    paddingHorizontal: 4,
  },
});
