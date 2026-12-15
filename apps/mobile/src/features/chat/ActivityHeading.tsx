import { useEffect, useRef, type ComponentRef } from "react";
import { Platform, Text, View } from "react-native";

import { useTheme } from "../../theme/theme";
import { radius } from "../../ui/geometry";

/** Give keyboard entry a compact target without adding a Tab stop to the activity. */
export function ActivityHeading({ title }: { title: string }) {
  const theme = useTheme();
  const heading = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (Platform.OS === "web" && !document.querySelector('[aria-modal="true"]')) {
      heading.current?.focus();
    }
  }, []);
  return (
    <View
      ref={heading}
      accessibilityRole="header"
      tabIndex={-1}
      style={{ alignSelf: "flex-start", borderRadius: radius.control, padding: 6, margin: -6 }}
    >
      <Text style={{ color: theme.colors.ink, fontWeight: "700", fontSize: theme.type.row }}>
        {title}
      </Text>
    </View>
  );
}
