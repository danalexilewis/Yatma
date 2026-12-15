import "../src/polyfills";
import "../src/application/gmailBackground";
import "../global.css";

import { RegistryProvider } from "@effect/atom-react";
import * as Linking from "expo-linking";
import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { Platform, ScrollView, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { AuthProvider } from "../src/features/auth/AuthProvider";
import { NotificationProvider } from "../src/features/notifications/NotificationProvider";
import { requestCaptureOpen } from "../src/features/capture/captureIntent";
import { WorkspaceFolderGate } from "../src/features/settings/WorkspaceFolderGate";
import { reconnectFolder } from "../src/db/phoneFolder";
import { AppStateProvider, useAppStore } from "../src/state/atoms";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { workspaceScene } from "../src/ui/WorkspaceFocus";
import { useTheme } from "../src/theme/theme";
import { BackButton } from "../src/ui/BackButton";
import { EmptyState } from "../src/ui/EmptyState";
import { TimeReportPrompt } from "../src/features/task/TimeReportDialog";
import { GmailProvider } from "../src/features/gmail/GmailProvider";
import { PlayerProvider } from "../src/features/player/PlayerProvider";
import { useSyncStatus } from "../src/state/syncStatusAtom";
import { HoverTooltips } from "../src/ui/HoverTooltips";
import { useReducedMotion } from "../src/ui/useReducedMotion";
import { WorkspaceShell } from "../src/ui/WorkspaceShell";

function useDictateShortcut() {
  const router = useRouter();

  useEffect(() => {
    function handleUrl(url: string | null) {
      if (!url) return;
      const parsed = Linking.parse(url);
      const path = parsed.path ?? "";
      const host = parsed.hostname ?? "";
      if (path === "capture" || host === "capture" || url.includes("://capture")) {
        requestCaptureOpen();
        router.navigate("/chat");
      }
    }

    void Linking.getInitialURL().then(handleUrl);
    const subscription = Linking.addEventListener("url", (event) => {
      handleUrl(event.url);
    });
    return () => subscription.remove();
  }, [router]);
}

/** Root layout: Gesture Handler, Markdown-backed state, Clerk, navigation stack. */
export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <ThemedApp />
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function ThemedApp() {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.canvas }}>
      <HoverTooltips />
      <RegistryProvider>
        <AppStateProvider>
          <AuthProvider>
            <StatusBar style={theme.scheme === "dark" ? "light" : "dark"} />
            <StorageGate>
              <PlayerProvider>
                <GmailProvider>
                  <DictateShortcutBridge />
                  <TimeReportPrompt />
                  <StorageErrorNotice />
                  <SyncUpgradeNotice />
                  <WorkspaceShell>
                    <Stack
                      screenLayout={workspaceScene}
                      screenOptions={{
                        headerShown: false,
                        headerTintColor: theme.colors.pine,
                        headerTitleStyle: {
                          color: theme.colors.ink,
                          fontWeight: "600",
                        },
                        headerStyle: {
                          backgroundColor: theme.colors.canvas,
                        },
                        headerShadowVisible: false,
                        contentStyle: {
                          backgroundColor: theme.colors.canvas,
                        },
                      }}
                    >
                      <Stack.Screen name="(tabs)" />
                      <Stack.Screen
                        name="focus"
                        options={{
                          presentation: "modal",
                          animation: reducedMotion ? "none" : "fade",
                        }}
                      />
                      <Stack.Screen name="(auth)/sign-in" options={{ presentation: "modal" }} />
                      <Stack.Screen
                        name="task/[id]"
                        options={{
                          presentation: "transparentModal",
                          headerShown: false,
                          title: "Task",
                          contentStyle: { backgroundColor: "transparent" },
                          animation: reducedMotion ? "none" : "fade",
                        }}
                      />
                      <Stack.Screen
                        name="contact/[id]"
                        options={{
                          headerShown: true,
                          title: "Contact",
                          headerBackVisible: false,
                          headerLeft: () => <BackButton useHistory parent="/contacts" label="Back" />,
                        }}
                      />
                      <Stack.Screen
                        name="page/[id]"
                        options={{
                          headerShown: true,
                          title: "Page",
                          headerBackVisible: false,
                          headerLeft: () => <BackButton useHistory parent="/projects" label="Back" />,
                        }}
                      />
                      <Stack.Screen
                        name="chat/[id]"
                        options={{ headerShown: true, title: "Chat" }}
                      />
                      <Stack.Screen
                        name="project/[id]"
                        options={{
                          headerShown: true,
                          title: "Project",
                          headerBackVisible: false,
                          headerLeft: () => <BackButton useHistory parent="/projects" label="Back" />,
                        }}
                      />
                    </Stack>
                  </WorkspaceShell>
                </GmailProvider>
              </PlayerProvider>
            </StorageGate>
          </AuthProvider>
        </AppStateProvider>
      </RegistryProvider>
    </View>
  );
}

function StorageGate(props: { readonly children: ReactNode }) {
  const { state, switchLocalAccount } = useAppStore();
  const [waiting, setWaiting] = useState(false);
  const [reconnectError, setReconnectError] = useState("");
  const needsFolder = state.storageError?.startsWith("Reconnect task folder");
  useEffect(() => {
    if (state.ready || Platform.OS !== "web") return;
    const timer = setTimeout(() => setWaiting(true), 1500);
    return () => clearTimeout(timer);
  }, [state.ready]);

  if (!state.ready) {
    return (
      <SafeAreaView
        style={{ flex: 1 }}
        accessibilityRole={state.storageError ? "alert" : undefined}
      >
        <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
          <EmptyState
            message={
              (needsFolder && reconnectError ? reconnectError : state.storageError) ??
              (waiting
                ? "Waiting for local storage. Close any Yatma tabs running an older version; this workspace will open automatically."
                : "Opening your local workspace…")
            }
            actionLabel={
              needsFolder
                ? "Reconnect folder"
                : state.storageError
                  ? Platform.OS === "web"
                    ? "Reload"
                    : "Retry"
                  : undefined
            }
            onAction={() => {
              if (needsFolder) {
                setReconnectError("");
                void reconnectFolder()
                  .then(() => switchLocalAccount(state.accountId))
                  .catch((error) => {
                    if (error instanceof Error && error.name === "AbortError") return;
                    setReconnectError("Could not reconnect. " + state.storageError);
                  });
              } else if (Platform.OS === "web") window.location.reload();
              else void switchLocalAccount(state.accountId).catch(() => {});
            }}
          />
        </ScrollView>
      </SafeAreaView>
    );
  }

  const Reminders = Platform.OS === "web" ? Fragment : NotificationProvider;
  return (
    <WorkspaceFolderGate key={state.accountId ?? "personal"}>
      <Reminders>{props.children}</Reminders>
    </WorkspaceFolderGate>
  );
}

function StorageErrorNotice() {
  const { state } = useAppStore();
  if (!state.storageError) return null;

  return (
    <View
      accessibilityRole="alert"
      style={{ backgroundColor: "#8B2F26", paddingHorizontal: 16, paddingVertical: 10 }}
    >
      <Text style={{ color: "#FFFFFF", fontSize: 14, fontWeight: "600" }}>
        {state.storageError}
      </Text>
    </View>
  );
}

function SyncUpgradeNotice() {
  const status = useSyncStatus();
  if (status !== "upgrade_required") return null;
  return (
    <View accessibilityRole="alert" style={{ backgroundColor: "#8B2F26", padding: 12 }}>
      <Text style={{ color: "#FFFFFF", fontWeight: "600" }}>
        Update Yatma to sync this workspace. Your local tasks and unsent changes are kept on this
        device.
      </Text>
    </View>
  );
}

function DictateShortcutBridge() {
  useDictateShortcut();
  return null;
}
