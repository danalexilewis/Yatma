import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { workspaceScene } from "../../src/ui/WorkspaceFocus";
import { useTheme } from "../../src/theme/theme";
import { workspaceLayout } from "../../src/ui/workspaceLayout";
import { stroke } from "../../src/ui/geometry";

// Keep secondary routes navigable without leaving empty flex items in the bar.
const secondaryTab = {
  tabBarButton: () => null,
  tabBarItemStyle: { display: "none" },
} as const;

function TabIcon(props: {
  readonly name: keyof typeof Ionicons.glyphMap;
  readonly color: string;
  readonly size: number;
}) {
  return <Ionicons name={props.name} size={props.size} color={props.color} />;
}

export default function TabsLayout() {
  const theme = useTheme();
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const tabs = workspaceLayout(width, height) === "tabs";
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
        name="index"
        options={{
          title: "Home",
          tabBarAccessibilityLabel: "Home",
          tabBarIcon: ({ color, size }) => (
            <TabIcon name="leaf-outline" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: "Conversation",
          tabBarLabel: width / scale < 480 ? "Chat" : "Conversation",
          tabBarAccessibilityLabel: "Conversation",
          tabBarIcon: ({ color, size }) => (
            <TabIcon name="chatbubble-ellipses-outline" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="today"
        options={{
          title: "Today",
          tabBarAccessibilityLabel: "Today",
          tabBarIcon: ({ color, size }) => (
            <TabIcon name="play-circle-outline" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="tasks"
        options={{
          title: "Tasks",
          tabBarAccessibilityLabel: "Tasks",
          tabBarIcon: ({ color, size }) => (
            <TabIcon name="checkbox-outline" color={String(color)} size={size} />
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
          tabBarIcon: ({ color, size }) => (
            <TabIcon name="menu-outline" color={String(color)} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="contacts"
        options={{ title: "Contacts", ...secondaryTab }}
      />
      <Tabs.Screen name="triage" options={secondaryTab} />
      <Tabs.Screen
        name="projects"
        options={{
          title: "Projects",
          ...secondaryTab,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          headerShown: true,
          headerShadowVisible: false,
          headerStyle: { backgroundColor: theme.colors.canvas },
          headerTintColor: theme.colors.ink,
          headerTitleStyle: { color: theme.colors.ink, fontWeight: "600" },
          title: "Settings",
          ...secondaryTab,
        }}
      />
    </Tabs>
  );
}
