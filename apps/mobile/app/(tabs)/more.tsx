import { Ionicons } from "@expo/vector-icons";
import { useRouter, type Href } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { focus } from "../../src/ui/focus";
import { useTheme } from "../../src/theme/theme";
import { Screen, ScreenHeader } from "../../src/ui";
import { radius, stroke } from "../../src/ui/geometry";

const destinations = [
  { label: "Projects", icon: "folder-outline", href: "/projects" },
  { label: "Contacts", icon: "people-outline", href: "/contacts" },
  { label: "Routines", icon: "repeat-outline", href: "/routines" },
  { label: "Focus mode", icon: "expand-outline", href: "/focus" },
  { label: "Settings", icon: "settings-outline", href: "/settings" },
] as const;

export default function MoreScreen() {
  const theme = useTheme();
  const router = useRouter();
  return (
    <Screen>
      <ScreenHeader title="More" subtitle="Projects, contacts, routines and settings" />
      <View
        {...focus.chrome}
        style={[
          styles.group,
          {
            marginHorizontal: theme.space.screenX,
            backgroundColor: theme.colors.chrome,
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
              borderTopLeftRadius: index === 0 ? radius.card : 0,
              borderTopRightRadius: index === 0 ? radius.card : 0,
              borderBottomLeftRadius: index === destinations.length - 1 ? radius.card : 0,
              borderBottomRightRadius: index === destinations.length - 1 ? radius.card : 0,
              gap: 14,
              paddingHorizontal: 14,
              backgroundColor: pressed ? theme.colors.chromeHover : theme.colors.chrome,
              borderTopWidth: index === 0 ? 0 : stroke.divider,
              borderTopColor: theme.colors.chromeLine,
            })}
          >
            <View style={[styles.icon, { backgroundColor: theme.colors.chromeActive }]}>
              <Ionicons name={item.icon} size={18} color={theme.colors.chromeInk} />
            </View>
            <Text
              style={{ flex: 1, color: theme.colors.chromeInk, fontSize: 16, fontWeight: "500" }}
            >
              {item.label}
            </Text>
            <Ionicons name="chevron-forward" size={16} color={theme.colors.chromeMuted} />
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: {
    borderRadius: radius.card,
    overflow: "hidden",
  },
  icon: {
    width: 32,
    height: 32,
    borderRadius: radius.tile,
    alignItems: "center",
    justifyContent: "center",
  },
});
