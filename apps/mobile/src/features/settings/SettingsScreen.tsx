import { ImageStorageSettingsPanel } from "./ImageStorageSettingsPanel";
import { useAuth, useUser } from "@clerk/expo";
import {
  PRIORITISATION_METHODS,
  resolvedApprovedMethods,
  withApprovedMethod,
  withoutApprovedMethod,
  type PingResult,
  type PrioritisationMethod,
  type UsageGetResult,
} from "@yatma/core";
import { useEffect, useState, type ReactNode } from "react";
import { Alert, Pressable, StyleSheet, Switch, Text, View } from "react-native";

import { wipeLocalData } from "../../db/database";
import { AccountActions } from "./AccountActions";
import { getSyncEngine } from "../../sync/engine";
import { getAutoSendDictation, setAutoSendDictation } from "./autoSendPreference";
import { useTheme } from "../../theme/theme";
import { Screen } from "../../ui";
import { Link } from "expo-router";
import { useAppStore } from "../../state/atoms";
import { AppearanceSettings } from "./AppearanceSettings";
import { ModelSettingsPanel } from "./ModelSettingsPanel";
import { SkillsSettingsPanel } from "./SkillsSettingsPanel";

function isClerkConfigured(): boolean {
  return Boolean(process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim());
}

/** Account, usage, export, delete account, sign out. */
export function SettingsScreen() {
  if (!isClerkConfigured()) {
    return (
      <SettingsBody
        signedIn={false}
        email={null}
        onSignOut={async () => {}}
        onDeleteAccount={async () => {}}
      />
    );
  }
  return <ClerkSettingsBody />;
}

function ClerkSettingsBody() {
  const { isSignedIn, signOut } = useAuth();
  const { user } = useUser();
  const { state } = useAppStore();
  async function onSignOut() {
    if (isSignedIn) await signOut();
  }

  async function onDeleteAccount() {
    const engine = getSyncEngine();
    if (!engine || !user?.id || !isSignedIn || !state.ready || state.accountId !== user.id)
      throw new Error("Account deletion is unavailable while offline.");
    await engine.deleteAccount();
    await wipeLocalData(user.id);
    if (getSyncEngine() === engine) await signOut();
  }

  return (
    <SettingsBody
      key={user?.id ?? "signed-out"}
      signedIn={Boolean(isSignedIn)}
      email={user?.primaryEmailAddress?.emailAddress ?? null}
      onSignOut={onSignOut}
      onDeleteAccount={onDeleteAccount}
    />
  );
}

function SettingsBody(props: {
  readonly signedIn: boolean;
  readonly email: string | null;
  readonly onSignOut: () => Promise<void>;
  readonly onDeleteAccount: () => Promise<void>;
}) {
  const theme = useTheme();
  const { state, executeLocalCommands } = useAppStore();
  const approved = resolvedApprovedMethods(state.folded.stackPreferences.get("default"));
  const [autoSend, setAutoSend] = useState(false);
  const [savingAutoSend, setSavingAutoSend] = useState(true);
  const [autoSendError, setAutoSendError] = useState<string | null>(null);

  const [pingResult, setPingResult] = useState<PingResult | null>(null);
  const [pingError, setPingError] = useState<string | null>(null);
  const [usage, setUsage] = useState<UsageGetResult | null>(null);
  const [usageError, setUsageError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getAutoSendDictation()
      .then((setting) => {
        if (active) setAutoSend(setting);
      })
      .catch(() => {
        if (active) setAutoSendError("Could not read the dictation setting.");
      })
      .finally(() => {
        if (active) setSavingAutoSend(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function onAutoSendChange(enabled: boolean) {
    setSavingAutoSend(true);
    setAutoSendError(null);
    try {
      await setAutoSendDictation(enabled);
      setAutoSend(enabled);
    } catch {
      setAutoSendError("Could not save the dictation setting. Try again.");
    } finally {
      setSavingAutoSend(false);
    }
  }

  async function onRefreshUsage() {
    setUsageError(null);
    const engine = getSyncEngine();
    if (!engine) {
      setUsage(null);
      setUsageError("Connect to your account to load usage.");
      return;
    }
    try {
      setUsage(await engine.client.usageGet());
    } catch (error) {
      setUsage(null);
      setUsageError(error instanceof Error ? error.message : "Usage could not be loaded.");
    }
  }

  useEffect(() => {
    void onRefreshUsage();
  }, []);

  async function onPing() {
    setPingError(null);
    const engine = getSyncEngine();
    if (!engine) {
      setPingError("sync engine not running");
      setPingResult(null);
      return;
    }
    try {
      const result = await engine.ping();
      setPingResult(result);
    } catch (error) {
      setPingResult(null);
      setPingError(error instanceof Error ? error.message : "ping failed");
    }
  }

  return (
    <Screen
      edges={[]}
      scroll
      style={{ backgroundColor: theme.colors.chrome }}
      contentStyle={{ paddingHorizontal: theme.space.screenX, paddingTop: 8, paddingBottom: 40 }}
    >
      <Section title="Theme">
        <AppearanceSettings />
      </Section>

      <Section title="Account">
        <Text style={{ color: theme.colors.ink, fontSize: theme.type.row }}>
          {props.email ?? (props.signedIn ? "Signed in" : "Signed out")}
        </Text>
        {!props.signedIn ? (
          <Link href="/(auth)/sign-in" style={{ color: theme.colors.pine, marginTop: 10 }}>
            Sign in to connect your devices
          </Link>
        ) : null}
      </Section>

      <Section title="AI chat">
        <ModelSettingsPanel key={state.accountId ?? "anonymous"} />
      </Section>

      <Section title="Image storage">
        <ImageStorageSettingsPanel key={state.accountId ?? "anonymous"} />
      </Section>

      <Section title="Skills">
        <SkillsSettingsPanel key={state.accountId ?? "anonymous"} />
      </Section>

      <Section title="Prioritisation methods">
        <Text style={{ color: theme.colors.muted, fontSize: theme.type.meta, marginBottom: 8 }}>
          Approved methods appear as slash commands and can be opened from conversation.
        </Text>
        {PRIORITISATION_METHODS.map((method) => {
          const on = approved.includes(method.id);
          return (
            <View key={method.id} style={styles.switchRow}>
              <Text style={{ color: theme.colors.ink, fontSize: theme.type.row, flex: 1 }}>
                {method.title}
              </Text>
              <Switch
                accessibilityLabel={`Allow ${method.title}`}
                value={on}
                onValueChange={(enabled) => {
                  const next = enabled
                    ? withApprovedMethod(state.folded.stackPreferences.get("default"), method.id)
                    : withoutApprovedMethod(
                        state.folded.stackPreferences.get("default"),
                        method.id,
                      );
                  void executeLocalCommands([
                    {
                      type: "preferences.update",
                      set: { approvedPrioritisationMethods: [...next] as PrioritisationMethod[] },
                    },
                  ]).catch((error) => {
                    Alert.alert(
                      "Could not save methods",
                      error instanceof Error ? error.message : String(error),
                    );
                  });
                }}
                trackColor={{ true: theme.colors.pine, false: theme.colors.line }}
              />
            </View>
          );
        })}
      </Section>

      <Section title="Usage today">
        <Text style={{ color: theme.colors.ink, fontSize: theme.type.row }}>
          {usage
            ? `${usage.used.toLocaleString()} / ${usage.limit.toLocaleString()} tokens`
            : (usageError ?? "Loading usage…")}
        </Text>
        {usage ? (
          <Text style={{ color: theme.colors.muted, fontSize: theme.type.meta, marginTop: 4 }}>
            Resets {new Date(usage.resetsAt).toLocaleString()}
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => void onRefreshUsage()}
          style={{ minHeight: 36, justifyContent: "center" }}
        >
          <Text style={{ color: theme.colors.pine, fontSize: theme.type.meta, fontWeight: "600" }}>
            Refresh usage
          </Text>
        </Pressable>
      </Section>

      <Section title="Dictation">
        <View style={styles.switchRow}>
          <Text style={{ color: theme.colors.ink, fontSize: theme.type.row, flex: 1 }}>
            Auto-send after dictate
          </Text>
          <Switch
            accessibilityLabel="Auto-send after dictate"
            disabled={savingAutoSend}
            value={autoSend}
            onValueChange={(value) => void onAutoSendChange(value)}
            trackColor={{ true: theme.colors.pine, false: theme.colors.line }}
          />
        </View>
        {autoSendError && (
          <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
            {autoSendError}
          </Text>
        )}
      </Section>

      <Section title="Debug">
        <Pressable
          accessibilityRole="button"
          onPress={() => void onPing()}
          style={{ minHeight: 36, justifyContent: "center" }}
        >
          <Text style={{ color: theme.colors.ink, fontSize: theme.type.row, fontWeight: "500" }}>
            Ping sync server
          </Text>
        </Pressable>
        <Text style={{ color: theme.colors.muted, fontSize: theme.type.meta, marginTop: 4 }}>
          {pingError
            ? `error: ${pingError}`
            : pingResult
              ? `ok=${String(pingResult.ok)} now=${pingResult.now}`
              : "not pinged"}
        </Text>
      </Section>

      <AccountActions {...props} />
    </Screen>
  );
}

function Section(props: { readonly title: string; readonly children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.sectionBlock}>
      <Text
        style={{
          color: theme.colors.muted,
          fontSize: 12,
          fontWeight: "600",
          marginBottom: 8,
          marginLeft: 4,
        }}
      >
        {props.title}
      </Text>
      <View
        style={[
          styles.section,
          {
            backgroundColor: theme.colors.surface,
          },
        ]}
      >
        {props.children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionBlock: {
    marginBottom: 18,
  },
  section: {
    borderRadius: 18,
    padding: 16,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
});
