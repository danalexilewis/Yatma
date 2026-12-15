import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { useWindowDimensions } from "react-native";

import { workspaceScene } from "../../src/ui/WorkspaceFocus";
import { useTheme } from "../../src/theme/theme";
import { workspaceLayout } from "../../src/ui/workspaceLayout";
import { stroke } from "../../src/ui/geometry";

function TabIcon(props: {
  readonly name: keyof typeof Ionicons.glyphMap;
  readonly color: string;
  readonly size: number;
}) {
  return <Ionicons name={props.name} size={props.size} color={props.color} />;
}

export default function TabsLayout() {
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const tabs = workspaceLayout(width, height) === "tabs";

  return (
    <Tabs
      screenLayout={workspaceScene}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.chromeInk,
        tabBarInactiveTintColor: theme.colors.chromeMuted,
        tabBarActiveBackgroundColor: theme.colors.chromeActive,
        tabBarStyle: {
          display: tabs ? "flex" : "none",
          backgroundColor: theme.colors.chrome,
          borderTopColor: theme.colors.chromeLine,
          borderTopWidth: stroke.divider,
        },
        tabBarLabelStyle: {
          fontSize: 11,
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
          tabBarIcon: ({ color, size }) => (
            <TabIcon name="leaf-outline" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: "Conversation",
          tabBarIcon: ({ color, size }) => (
            <TabIcon name="chatbubble-ellipses-outline" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="today"
        options={{
          title: "Today",
          tabBarIcon: ({ color, size }) => (
            <TabIcon name="play-circle-outline" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="tasks"
        options={{
          title: "Tasks",
          tabBarIcon: ({ color, size }) => (
            <TabIcon name="checkbox-outline" color={String(color)} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="routines"
        options={{
          title: "Routines",
          tabBarButton: () => null,
          tabBarIcon: ({ color, size }) => (
            <TabIcon name="repeat-outline" color={String(color)} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: "More",
          tabBarIcon: ({ color, size }) => (
            <TabIcon name="menu-outline" color={String(color)} size={size} />
          ),
        }}
      />
      <Tabs.Screen name="triage" options={{ tabBarButton: () => null }} />
      <Tabs.Screen
        name="projects"
        options={{
          title: "Projects",
          tabBarButton: () => null,
          tabBarIcon: ({ color, size }) => (
            <TabIcon name="folder-outline" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Settings",
          headerShown: true,
          headerShadowVisible: false,
          headerStyle: { backgroundColor: theme.colors.canvas },
          headerTintColor: theme.colors.ink,
          headerTitleStyle: { color: theme.colors.ink, fontWeight: "600" },
          tabBarButton: () => null,
          tabBarIcon: ({ color, size }) => (
            <TabIcon name="settings-outline" size={size} color={String(color)} />
          ),
        }}
      />
    </Tabs>
  );
}
