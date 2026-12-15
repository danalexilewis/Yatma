import { Pressable, StyleSheet, Text, View } from "react-native";

import { useTheme } from "../theme/theme";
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
      {props.segments.map((segment) => {
        const active = segment.key === props.value;
        return (
          <Pressable
            key={segment.key}
            onPress={() => props.onChange(segment.key)}
            style={[
              styles.segment,
              {
                backgroundColor: active ? theme.colors.surface : "transparent",
                minHeight: 34,
                boxShadow: active ? "0 1px 3px rgba(17, 18, 22, 0.12)" : undefined,
              },
            ]}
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
  segment: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.control,
    paddingHorizontal: 4,
  },
});
