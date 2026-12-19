import { TaskFolderSettings } from "./TaskFolderSettings";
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

import { focus } from "../../ui/focus";
import { storeWorkspaceKey } from "../auth/workspaceKey";
import { usePersonalCloud } from "../auth/workspaceContext";
import { resolveClerkPublishableKey } from "../auth/cloudConfig";
import { wipeLocalData } from "../../db/database";
import { AccountActions } from "./AccountActions";
import { useSyncStatus } from "../../state/syncStatusAtom";
import { getSyncEngine } from "../../sync/engine";
import { getAutoSendDictation, setAutoSendDictation } from "./autoSendPreference";
import {
  downloadLocalLanguage,
  downloadLocalSpeech,
  probeLocalLanguage,
  probeLocalSpeech,
  type LocalSpeechStatus,
} from "../dictation/localSpeech";
import { getConnectedTranscription, setConnectedTranscription } from "./voicePreferences";
import { useGmail } from "../gmail/context";
import { GmailControls } from "../gmail/GmailControls";
import { useTheme } from "../../theme/theme";
import { SettingsLayout } from "./SettingsLayout";
import { ConnectedAgentsSettings } from "./ConnectedAgentsSettings";
import { Link } from "expo-router";
import { useAppStore } from "../../state/atoms";
import { AppearanceSettings } from "./AppearanceSettings";
import { NotificationSettings } from "./NotificationSettings";
import { MorningReviewSettings } from "./MorningReviewSettings";
import { ModelSettingsPanel } from "./ModelSettingsPanel";
import { SkillsSettingsPanel } from "./SkillsSettingsPanel";
import { stroke } from "../../ui/geometry";

/** Local and Clerk workspaces share the same settings sections. */
export function SettingsScreen() {
  if (!resolveClerkPublishableKey()) {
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
  const cloud = usePersonalCloud();
  const { state } = useAppStore();
  async function onSignOut() {
    if (isSignedIn) await signOut();
  }

  async function onDeleteAccount() {
    const engine = getSyncEngine();
    if (
      !user?.id ||
      !isSignedIn ||
      !state.ready ||
      state.accountId !== user.id ||
      !cloud ||
      cloud.loading ||
      cloud.loadFailed ||
      (cloud.origin && !engine)
    )
      throw new Error("Account deletion is unavailable while offline.");
    if (engine) await engine.deleteAccount();
    if (getSyncEngine() !== engine) throw new Error("Account changed");
    engine?.stop();
    await storeWorkspaceKey(user.id, null);
    await wipeLocalData(user.id);
    await user.delete();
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
  const { state } = useAppStore();
  const cloud = usePersonalCloud();

  const gmail = useGmail();
  const connected = useSyncStatus() === "connected" && !!getSyncEngine();

  return (
    <SettingsLayout
      key={state.accountId ?? "personal"}
      panels={{
        appearance: <AppearanceSettings />,
        "morning-review": <MorningReviewSettings />,
        notifications: <NotificationSettings />,
        prioritisation: <PrioritisationSettings />,
        "ai-chat": (
          <>
            {props.signedIn && !cloud?.origin ? (
              <Text style={{ color: theme.colors.muted }}>
                Connect your Cloudflare workspace in Account before adding your OpenRouter key.
              </Text>
            ) : (
              <ModelSettingsPanel />
            )}
            {connected && <UsageSettings />}
          </>
        ),
        "connected-agents": <ConnectedAgentsSettings />,
        skills: <SkillsSettingsPanel />,
        dictation: <DictationSettings />,
        gmail: gmail?.configured || gmail?.mailbox ? <GmailControls settings /> : null,
        storage: (
          <>
            <TaskFolderSettings />
            {connected && (
              <Subsection title="Image storage">
                <ImageStorageSettingsPanel />
              </Subsection>
            )}
          </>
        ),
        account: (
          <>
            <View>
              <Text style={{ color: theme.colors.ink, fontSize: theme.type.row }}>
                {props.email ?? (props.signedIn ? "Signed in" : "Local workspace")}
              </Text>
              {!cloud?.origin ? (
                <>
                  <Text style={{ color: theme.colors.muted, lineHeight: 21, marginTop: 6 }}>
                    Your tasks are saved as Markdown files in your workspace folder.
                  </Text>
                  {resolveClerkPublishableKey() && (
                    <Link
                      href="/(auth)/sign-in"
                      style={{
                        color: theme.colors.pine,
                        fontWeight: "600",
                        lineHeight: 20,
                        paddingVertical: 14,
                      }}
                    >
                      <Text {...focus.label}>Account settings</Text>
                    </Link>
                  )}
                </>
              ) : (
                <Text style={{ color: theme.colors.muted, lineHeight: 21, marginTop: 6 }}>
                  Your Cloudflare workspace · {cloud.origin}
                </Text>
              )}
            </View>
            {connected && <ConnectionSettings />}
            <AccountActions {...props} />
          </>
        ),
      }}
    />
  );
}

function PrioritisationSettings() {
  const theme = useTheme();
  const { state, executeLocalCommands } = useAppStore();
  const approved = resolvedApprovedMethods(state.folded.stackPreferences.get("default"));

  return (
    <View>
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
                  : withoutApprovedMethod(state.folded.stackPreferences.get("default"), method.id);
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
    </View>
  );
}

function UsageSettings() {
  const theme = useTheme();
  const [usage, setUsage] = useState<UsageGetResult | null>(null);
  const [usageError, setUsageError] = useState<string | null>(null);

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

  return (
    <Subsection title="Usage today">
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
        style={{ minHeight: 48, justifyContent: "center" }}
      >
        <Text
          {...focus.label}
          style={{ color: theme.colors.pine, fontSize: theme.type.meta, fontWeight: "600" }}
        >
          Refresh usage
        </Text>
      </Pressable>
      <Link
        href="https://openrouter.ai/settings/keys"
        target="_blank"
        rel="noopener noreferrer"
        style={{ color: theme.colors.pine, lineHeight: 20, paddingVertical: 14, fontWeight: "500" }}
      >
        <Text {...focus.label}>Set a spending limit on your OpenRouter key ↗</Text>
      </Link>
    </Subsection>
  );
}

function DictationSettings() {
  const theme = useTheme();
  const [autoSend, setAutoSend] = useState(false);
  const [savingAutoSend, setSavingAutoSend] = useState(true);
  const [autoSendError, setAutoSendError] = useState<string | null>(null);
  const [speech, setSpeech] = useState<LocalSpeechStatus | null>(null);
  const [language, setLanguage] = useState<LocalSpeechStatus | null>(null);
  const [connectedTranscription, setConnectedTranscriptionState] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);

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
    void Promise.all([probeLocalSpeech(), probeLocalLanguage(), getConnectedTranscription()])
      .then(([speechStatus, languageStatus, connected]) => {
        if (!active) return;
        setSpeech(speechStatus);
        setLanguage(languageStatus);
        setConnectedTranscriptionState(connected);
      })
      .catch(() => {
        if (active) setModelError("Could not read the local models.");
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

  return (
    <View>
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
      <ModelRow
        title="On-device speech"
        status={speech}
        onDownload={() => {
          void downloadLocalSpeech()
            .then(() => probeLocalSpeech())
            .then(setSpeech)
            .catch((cause: unknown) => {
              setModelError(cause instanceof Error ? cause.message : "Could not download speech.");
            });
        }}
      />
      <ModelRow
        title="On-device language model"
        status={language}
        onDownload={() => {
          void downloadLocalLanguage()
            .then(() => probeLocalLanguage())
            .then(setLanguage)
            .catch((cause: unknown) => {
              setModelError(cause instanceof Error ? cause.message : "Could not download the language model.");
            });
        }}
      />
      <View style={styles.switchRow}>
        <Text style={{ color: theme.colors.ink, fontSize: theme.type.row, flex: 1 }}>
          Connected transcription. Audio is sent off this device.
        </Text>
        <Switch
          accessibilityLabel="Connected transcription"
          value={connectedTranscription}
          onValueChange={(value) => {
            void setConnectedTranscription(value)
              .then(() => setConnectedTranscriptionState(value))
              .catch(() => setModelError("Could not save connected transcription."));
          }}
          trackColor={{ true: theme.colors.pine, false: theme.colors.line }}
        />
      </View>
      <View style={styles.switchRow}>
        <Text style={{ color: theme.colors.muted, fontSize: theme.type.row, flex: 1 }}>
          Connected field help. The transcript would be sent off this device. This choice stays off until that service exists.
        </Text>
        <Switch
          accessibilityLabel="Connected field help"
          disabled
          value={false}
          trackColor={{ true: theme.colors.pine, false: theme.colors.line }}
        />
      </View>
      {modelError ? (
        <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
          {modelError}
        </Text>
      ) : null}
    </View>
  );
}

function ModelRow(props: {
  readonly title: string;
  readonly status: LocalSpeechStatus | null;
  readonly onDownload: () => void;
}) {
  const theme = useTheme();
  const sentence = !props.status
    ? "Checking this phone."
    : props.status.state === "ready"
      ? `Ready for ${props.status.locale}.`
      : props.status.state === "needs_download"
        ? props.status.reason
        : props.status.reason;
  return (
    <View style={{ marginTop: 16, gap: 6 }}>
      <Text style={{ color: theme.colors.ink, fontSize: theme.type.row }}>{props.title}</Text>
      <Text style={{ color: theme.colors.muted, fontSize: theme.type.meta }}>{sentence}</Text>
      {props.status?.state === "needs_download" ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Download ${props.title}`} onPress={props.onDownload}>
          <Text style={{ color: theme.colors.pine, fontWeight: "600" }}>Download</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function ConnectionSettings() {
  const theme = useTheme();
  const [pingResult, setPingResult] = useState<PingResult | null>(null);
  const [pingError, setPingError] = useState<string | null>(null);
  async function onPing() {
    setPingError(null);
    const engine = getSyncEngine();
    if (!engine) {
      setPingError("Connect your workspace to check sync.");
      setPingResult(null);
      return;
    }
    try {
      const result = await engine.ping();
      setPingResult(result);
    } catch (error) {
      setPingResult(null);
      setPingError(error instanceof Error ? error.message : "Could not reach the sync server.");
    }
  }

  return (
    <Subsection title="Connection">
      <Pressable
        accessibilityRole="button"
        onPress={() => void onPing()}
        style={{ minHeight: 48, justifyContent: "center" }}
      >
        <Text
          {...focus.label}
          style={{ color: theme.colors.ink, fontSize: theme.type.row, fontWeight: "500" }}
        >
          Check sync connection
        </Text>
      </Pressable>
      {pingError || pingResult ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{ color: theme.colors.muted, fontSize: theme.type.meta }}
        >
          {pingError ?? `Connected · ${pingResult?.now}`}
        </Text>
      ) : null}
    </Subsection>
  );
}

function Subsection(props: { readonly title: string; readonly children: ReactNode }) {
  const { colors, type } = useTheme();
  return (
    <View style={{ borderTopWidth: stroke.divider, borderColor: colors.line, paddingTop: 24 }}>
      <Text
        role="heading"
        aria-level={3}
        style={{ color: colors.ink, fontSize: type.row, fontWeight: "600", marginBottom: 12 }}
      >
        {props.title}
      </Text>
      {props.children}
    </View>
  );
}

const styles = StyleSheet.create({
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    gap: 12,
  },
});
