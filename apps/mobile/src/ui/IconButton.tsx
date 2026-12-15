import { Ionicons } from "@expo/vector-icons";
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { useTheme } from "../theme/theme";
import { usePressScale } from "./Motion";
import { radius } from "./geometry";

type IconName = keyof typeof Ionicons.glyphMap;

type IconButtonProps = {
  readonly name: IconName;
  readonly nativeID?: string;
  readonly outsideFocus?: boolean;
  readonly tooltip?: string;
  readonly onPress?: () => void;
  readonly onLongPress?: () => void;
  readonly accessibilityLabel: string;
  readonly color?: string;
  readonly pressedColor?: string;
  readonly size?: number;
  readonly disabled?: boolean;
  readonly style?: StyleProp<ViewStyle>;
};

/** 44pt icon hit target used for header and composer actions. */
export function IconButton(props: IconButtonProps) {
  const theme = useTheme();
  const press = usePressScale();
  const size = props.size ?? 22;
  return (
    <Pressable
      nativeID={props.nativeID}
      onPress={props.onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      onLongPress={props.onLongPress}
      disabled={props.disabled}
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel}
      {...(Platform.OS === "web"
        ? { dataSet: { focus: props.outsideFocus ? undefined : "inset", tooltip: props.tooltip ?? props.accessibilityLabel } }
        : {})}
      hitSlop={8}
      style={({ pressed }) => [
        styles.hit,
        {
          minWidth: theme.touch,
          minHeight: theme.touch,
          borderRadius: radius.round,
          backgroundColor:
            pressed && !props.disabled ? (props.pressedColor ?? theme.colors.wash) : "transparent",
          opacity: props.disabled ? 0.4 : 1,
        },
        props.style,
      ]}
    >
      <Animated.View style={{ transform: [{ scale: press.scale }] }}>
        <Ionicons name={props.name} size={size} color={props.color ?? theme.colors.ink} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hit: {
    alignItems: "center",
    justifyContent: "center",
  },
});
