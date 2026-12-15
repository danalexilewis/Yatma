import { Ionicons } from "@expo/vector-icons";
import { Tabs, usePathname } from "expo-router";
import { PlatformPressable } from "expo-router/react-navigation";
import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SpringMark } from "../../src/ui/Motion";
import { workspaceScene } from "../../src/ui/WorkspaceFocus";
import { useAssistantName, useTheme } from "../../src/theme/theme";
import { workspaceLayout } from "../../src/ui/workspaceLayout";
import { stroke } from "../../src/ui/geometry";

// Keep secondary routes navigable without leaving empty flex items in the bar.
const secondaryTab = {
  tabBarButton: () => null,
  tabBarItemStyle: { display: "none" },
} as const;

function TabIcon(props: {
  readonly active: boolean;
  readonly name: keyof typeof Ionicons.glyphMap;
  readonly color: string;
  readonly size: number;
}) {
  return (
    <SpringMark tab active={props.active}>
      <Ionicons name={props.name} size={props.size} color={props.color} />
    </SpringMark>
  );
}

export default function TabsLayout() {
  const theme = useTheme();
  const assistantName = useAssistantName();
  // The navigator mounts both tinted copies of each icon, even when inactive.
  const path = usePathname();
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const tabs = workspaceLayout(width, height) === "tabs";
  // Secondary routes share More's tab even though Expo registers each URL separately.
  const inMore = ["/projects", "/contacts", "/settings", "/routines"].includes(path);
  const labelHeight = 14;
  const scale = Math.max(1, fontScale);

  return (
    <Tabs
      screenLayout={workspaceScene}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.chromeInk,
        tabBarInactiveTintColor: theme.colors.chromeMuted,
        tabBarActiveBackgroundColor: theme.colors.chromeActive,
        tabBarLabelPosition: "below-icon",
        tabBarStyle: {
          display: tabs ? "flex" : "none",
          height: 56 + insets.bottom + Math.ceil(labelHeight * (scale - 1)),
          backgroundColor: theme.colors.chrome,
          borderTopColor: theme.colors.chromeLine,
          borderTopWidth: stroke.divider,
        },
        tabBarIconStyle: { height: 30 },
        tabBarLabelStyle: {
          fontSize: 11,
          lineHeight: labelHeight,
          fontWeight: "600",
        },
        sceneStyle: {
          flex: 1,
          backgroundColor: theme.colors.canvas,
        },
      }}
    >
      <Tabs.Screen
        name="today"
        options={{
          title: "Today",
          tabBarAccessibilityLabel: "Today",
          tabBarIcon: ({ color, size }) => (
            <TabIcon
              active={tabs && path === "/today"}
              name="play-circle-outline"
              size={size}
              color={String(color)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: assistantName,
          tabBarLabel: assistantName,
          tabBarAccessibilityLabel: assistantName,
          tabBarIcon: ({ color, size }) => (
            <TabIcon
              active={tabs && path === "/chat"}
              name="chatbubble-ellipses-outline"
              size={size}
              color={String(color)}
            />
          ),
        }}
      />
      <Tabs.Screen name="index" options={secondaryTab} />
      <Tabs.Screen
        name="tasks"
        options={{
          title: "Tasks",
          tabBarAccessibilityLabel: "Tasks",
          tabBarIcon: ({ color, size }) => (
            <TabIcon
              active={tabs && path === "/tasks"}
              name="checkbox-outline"
              color={String(color)}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="routines"
        options={{
          title: "Routines",
          ...secondaryTab,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: "More",
          tabBarAccessibilityLabel: "More",
          tabBarButton: (props) => (
            <PlatformPressable
              {...props}
              aria-selected={inMore || props["aria-selected"]}
              style={[props.style, inMore && { backgroundColor: theme.colors.chromeActive }]}
            />
          ),
          tabBarIcon: ({ color, size }) => (
            <TabIcon
              active={tabs && (inMore || path === "/more")}
              name="menu-outline"
              color={String(color)}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen name="contacts" options={{ title: "Contacts", ...secondaryTab }} />
      <Tabs.Screen name="triage" options={secondaryTab} />
      <Tabs.Screen
        name="projects"
        options={{
          title: "Projects",
          ...secondaryTab,
        }}
      />
      <Tabs.Screen name="settings" options={{ title: "Settings", ...secondaryTab }} />
    </Tabs>
  );
}
