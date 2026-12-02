import { Ionicons } from "@expo/vector-icons";
import { useRouter, type Href } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useTheme } from "../../src/theme/theme";
import { Screen, ScreenHeader } from "../../src/ui";

const destinations = [
  { label: "Projects", icon: "folder-outline", href: "/projects" },
  { label: "Routines", icon: "repeat-outline", href: "/routines" },
  { label: "Focus mode", icon: "expand-outline", href: "/focus" },
  { label: "Settings", icon: "settings-outline", href: "/settings" },
] as const;

export default function MoreScreen() {
  const theme = useTheme();
  const router = useRouter();
  return (
    <Screen style={{ backgroundColor: theme.colors.chrome }}>
      <ScreenHeader title="More" subtitle="Projects, routines, and settings" />
      <View
        style={[
          styles.group,
          {
            marginHorizontal: theme.space.screenX,
            backgroundColor: theme.colors.surface,
          },
        ]}
      >
        {destinations.map((item, index) => (
          <Pressable
            key={item.href}
            accessibilityRole="link"
            accessibilityLabel={item.label}
            onPress={() => router.push(item.href as Href)}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              minHeight: 56,
              gap: 14,
              paddingHorizontal: 14,
              backgroundColor: pressed ? theme.colors.wash : theme.colors.surface,
              borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
              borderTopColor: theme.colors.line,
            })}
          >
            <View style={[styles.icon, { backgroundColor: theme.colors.pineSoft }]}>
              <Ionicons name={item.icon} size={18} color={theme.colors.pine} />
            </View>
            <Text style={{ flex: 1, color: theme.colors.ink, fontSize: 16, fontWeight: "500" }}>
              {item.label}
            </Text>
            <Ionicons name="chevron-forward" size={16} color={theme.colors.muted} />
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: {
    borderRadius: 18,
    overflow: "hidden",
  },
  icon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
});
