import { useEffect, useRef } from "react";
import { Animated, Easing, Text, View } from "react-native";

import { useTheme } from "../../theme/theme";
import { radius } from "../../ui/geometry";
import { useReducedMotion } from "../../ui/useReducedMotion";

function describeTool(tool?: string | null) {
  switch (tool) {
    case "list_tasks":
      return { icon: "📋", label: "Checking tasks" };
    case "list_projects":
      return { icon: "📁", label: "Checking projects" };
    case "list_contacts":
      return { icon: "👤", label: "Checking contacts" };
    case "list_expectations":
      return { icon: "📋", label: "Checking follow-ups" };
    case "apply_changes":
      return { icon: "✏️", label: "Applying changes" };
    default:
      return tool
        ? { icon: "🔎", label: "Checking workspace" }
        : { icon: "💬", label: "Thinking" };
  }
}

/** Shows the latest observed step while a chat reply is pending. */
export function ChatProgress({ tool }: { readonly tool?: string | null }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const phase = useRef(new Animated.Value(0)).current;
  const { icon, label } = describeTool(tool);

  useEffect(() => {
    if (reduced) return;
    const animation = Animated.loop(
      Animated.timing(phase, {
        toValue: 1,
        duration: 1000,
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      }),
    );
    animation.start();
    return () => {
      animation.stop();
      phase.setValue(0);
    };
  }, [phase, reduced]);

  return (
    <View
      role="status"
      accessibilityLiveRegion="polite"
      aria-label={label}
      style={{
        alignSelf: "flex-start",
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginVertical: 6,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: radius.round,
        backgroundColor: colors.wash,
      }}
    >
      <Text aria-hidden>{icon}</Text>
      <View aria-hidden style={{ flexDirection: "row", gap: 3 }}>
        {[0.16, 0.36, 0.56].map((peak) => (
          <Animated.View
            key={peak}
            style={{
              borderRadius: 2,
              width: 4,
              height: 4,
              backgroundColor: colors.muted,
              opacity: reduced
                ? 1
                : phase.interpolate({
                    inputRange: [0, peak - 0.15, peak, peak + 0.15, 1],
                    outputRange: [0.4, 0.4, 1, 0.4, 0.4],
                  }),
            }}
          />
        ))}
      </View>
    </View>
  );
}
