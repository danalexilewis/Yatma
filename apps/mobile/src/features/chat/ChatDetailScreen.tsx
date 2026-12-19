import { ActivityDock } from "./ActivityDock";
import { useConversationActivity } from "./useConversationActivity";
import type { BatchCommand, ChatStreamItem } from "@yatma/core";
import {
  PLAN_TODAY_COMMAND,
  assistantMessageId,
  formatRef,
  generateShortId,
  PERSONAL_THREAD_ID,
} from "@yatma/core";
import { useIsFocused, useGlobalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { ReviewPanel } from "./ReviewPanel";
import { latestAgentChange } from "./agentChange";
import { ChangeCard } from "./ChangeCard";
import { summarizeChangeEvents } from "./changeSummary";
import { ConversationSearch } from "./ConversationSearch";
import { TaskThread } from "./TaskThread";
import { ThreadComposer } from "./ThreadComposer";
import { useTaskNavigation } from "../task/useTaskNavigation";
import { useStackPlayer } from "../player/PlayerProvider";
import { CaptureSheet } from "../capture/CaptureSheet";
import { consumeCaptureOpen, subscribeCaptureOpen } from "../capture/captureIntent";
import { useDictation, useVoiceReady } from "../dictation";
import { getAutoSendDictation } from "../settings/autoSendPreference";
import { useAppStore } from "../../state/atoms";
import {
  findActiveChatTurn,
  resumeChatTurn,
  sendChatTurn,
  stopChatTurn,
} from "../../sync/chatClient";
import { getLocalModelSettings } from "../settings/localModelSettings";
import { useSyncStatus } from "../../state/syncStatusAtom";
import { getSyncEngine } from "../../sync/engine";
import { sendLocalDevChatTurn } from "../../sync/localDevChat";
import { useAssistantName, useTheme } from "../../theme/theme";
import { Screen, ScreenHeader } from "../../ui";
import { UndoReasonDialog } from "../../ui/UndoReasonDialog";
import { consumePlanToday } from "./planIntent";

/** The permanent conversation keeps its original replies and live task references. */
export function ChatDetailScreen() {
  const {
    taskId,
    pageId,
    projectId: discussedProjectId,
  } = useGlobalSearchParams<{
    taskId?: string;
    pageId?: string;
    projectId?: string;
  }>();
  const router = useRouter();
  const theme = useTheme();
  const player = useStackPlayer();
  const taskNavigation = useTaskNavigation();
  const assistantName = useAssistantName();
  const store = useAppStore();
  const dictation = useDictation();
  const voiceReady = useVoiceReady();
  useEffect(() => {
    if (!dictation.recording || !dictation.partial) return;
    setDraft(dictation.partial);
  }, [dictation.partial, dictation.recording]);
  const connected = useSyncStatus() === "connected" && !!getSyncEngine();
  const [planSetup, setPlanSetup] = useState(false);
  const [draft, setDraft] = useState("");
  const [followRequest, setFollowRequest] = useState(0);
  const [streamTurnId, setStreamTurnId] = useState<string | null>(null);
  const [streamAt, setStreamAt] = useState("");
  const [captureOpen, setCaptureOpen] = useState(false);
  const [streaming, setStreaming] = useState("");
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const activity = useConversationActivity(busy);
  const returning = useRef(false);
  useEffect(() => {
    returning.current = !!activity.active;
    if (activity.active) setSearchQuery(null);
  }, [activity.active?.messageId]);
  const blocked = useRef(false);
  blocked.current = activity.locked;
  const [turnId, setTurnId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [undoTarget, setUndoTarget] = useState<string | null>(null);
  const liveChange = latestAgentChange(store.state.folded.events, PERSONAL_THREAD_ID);
  const composerSubmit = useRef<((text: string) => Promise<void>) | null>(null);
  const focusNonce = useRef(0);
  const observedTurnIds = useRef(new Set<string>());
  const [searchQuery, setSearchQuery] = useState<string | null>(null);
  const [focusMessage, setFocusMessage] = useState<{
    readonly chatId: string;
    readonly messageId: string;
    readonly request: number;
  } | null>(null);
  const chat = store.state.folded.chats.get(PERSONAL_THREAD_ID);
  const localTurn = useRef<AbortController | null>(null);
  const accountRef = useRef(store.state.accountId);
  accountRef.current = store.state.accountId;

  useEffect(() => {
    localTurn.current?.abort();
    setPlanSetup(false);
    setActiveTool(null);
    setStreaming("");
    setStreamTurnId(null);
    setUndoTarget(null);
    setBusy(false);
    setTurnId(null);
    setDraft("");
    setError(null);
    setSearchQuery(null);
    setFocusMessage(null);
  }, [store.state.accountId]);

  useEffect(() => {
    function openIfPending() {
      if (consumeCaptureOpen()) setCaptureOpen(true);
    }
    openIfPending();
    return subscribeCaptureOpen(openIfPending);
  }, []);

  useEffect(() => {
    if (activity.locked || !store.state.ready || (!taskId && !pageId && !discussedProjectId))
      return;
    const task = [...store.state.folded.tasks.values()].find((item) => item.id === taskId);
    const page = [...store.state.folded.pages.values()].find((item) => item.id === pageId);
    const discussedProject = [...store.state.folded.projects.values()].find(
      (item) => item.id === discussedProjectId,
    );
    if (task) setDraft(`About ${formatRef("task", task.id, task.title)}: `);
    else if (page) setDraft(`About ${formatRef("page", page.id, page.title)}: `);
    else if (discussedProject)
      setDraft(`About ${formatRef("project", discussedProject.id, discussedProject.title)}: `);
    else return;
    router.setParams({
      taskId: undefined,
      pageId: undefined,
      projectId: undefined,
    });
  }, [activity.locked, taskId, pageId, discussedProjectId, store.state.ready]);

  function applyTurnItem(item: ChatStreamItem) {
    if (item.kind === "started") {
      observedTurnIds.current.add(item.turnId);
      setTurnId(item.turnId);
      setStreamTurnId(item.turnId);
      setStreamAt(new Date().toISOString());
    }
    if (item.kind === "tool_started") setActiveTool(item.tool);
    if (item.kind === "text_delta") {
      setActiveTool(null);
      setStreaming((prev) => prev + item.text);
    }
    if (item.kind === "changes") {
      void store
        .mergeRemoteEvents(item.events)
        .catch((cause: unknown) =>
          setError(cause instanceof Error ? cause.message : "Could not save the changes."),
        );
    }
    if (item.kind === "done") {
      setActiveTool(null);
      setTurnId(null);
    }
  }

  useEffect(() => {
    if (
      streamTurnId &&
      chat?.messages.some((message) => message.id === assistantMessageId(streamTurnId))
    ) {
      setStreaming("");
      setStreamTurnId(null);
    }
  }, [chat?.messages, streamTurnId]);

  useEffect(() => {
    if (!store.state.ready) return;
    let current = true;
    observedTurnIds.current.clear();
    async function recover() {
      try {
        const activeTurnId = await findActiveChatTurn(PERSONAL_THREAD_ID);
        if (!current || !activeTurnId || observedTurnIds.current.has(activeTurnId)) return;
        setBusy(true);
        setError(null);
        setStreaming("");
        setUndoTarget(null);
        await resumeChatTurn({
          chatId: PERSONAL_THREAD_ID,
          handlers: {
            onItem: (item) => {
              if (current) applyTurnItem(item);
            },
            onError: (cause) => {
              if (current) setError(cause instanceof Error ? cause.message : String(cause));
            },
          },
        });
      } catch (cause) {
        if (current) setError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        if (current) {
          setBusy(false);
          setTurnId(null);
        }
      }
    }
    void recover();
    return () => {
      current = false;
    };
  }, [store.state.ready, store.state.accountId]);

  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) setPlanSetup(false);
    if (!focused || !store.state.ready || !activity.restored || !consumePlanToday()) return;
    if (busy || activity.locked || !composerSubmit.current) {
      setError("Finish the current activity or reply, then try Plan today again.");
      return;
    }
    void composerSubmit.current(PLAN_TODAY_COMMAND);
  }, [focused, store.state.ready, activity.restored, activity.locked, busy]);

  async function onMic() {
    if (blocked.current || busy || dictation.transcribing) return;
    dictation.clearError();
    setError(null);
    try {
      const engine = getSyncEngine();
      const result = await dictation.toggle(
        engine ? (method, payload) => engine.client.callRpc(method, payload) : undefined,
      );
      if (!result) return;
      if (!result.text.trim()) {
        setError("No speech was transcribed. Check microphone access and try again.");
        return;
      }
      let autoSend = false;
      try {
        autoSend = await getAutoSendDictation();
      } catch {
        setError("Could not read the auto-send setting. The transcript is available to edit.");
      }
      if (!blocked.current && autoSend && composerSubmit.current)
        await composerSubmit.current(result.text);
      else setDraft((prev) => (prev ? `${prev} ${result.text}` : result.text));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Dictation failed. Try again.");
    }
  }

  async function onSend(text: string) {
    if (blocked.current || busy) return;
    const accountId = store.state.accountId;
    if (text.toLowerCase().split(/\s+/, 1)[0] === PLAN_TODAY_COMMAND) {
      const engine = getSyncEngine();
      const settings = engine
        ? await engine.client.getModelSettings().catch(() => null)
        : accountId
          ? null
          : await getLocalModelSettings(null).catch(() => null);
      if (accountRef.current !== accountId || getSyncEngine() !== engine || blocked.current) return;
      if (!settings || settings.source === "missing") {
        setError(null);
        setPlanSetup(true);
        setFollowRequest((request) => request + 1);
        return;
      }
    }
    setPlanSetup(false);
    const messageId = generateShortId("c_");
    const commands: BatchCommand[] = [];
    if (!chat)
      commands.push({
        type: "chat.create",
        chatId: PERSONAL_THREAD_ID,
        input: { projectId: null, title: "My thread" },
      });
    commands.push({
      type: "chat.message",
      chatId: PERSONAL_THREAD_ID,
      messageId,
      role: "user",
      text,
    });
    // Save the message before clearing the composer or starting network work.
    await store.executeLocalCommands(commands);
    if (accountRef.current !== accountId) return;
    setSearchQuery(null);
    setFollowRequest((request) => request + 1);
    setDraft((current) => (current.trim() === text ? "" : current));
    setBusy(true);
    setActiveTool(null);
    setError(null);
    setStreaming("");
    setUndoTarget(null);
    try {
      const onItem = (item: ChatStreamItem) => {
        if (accountRef.current === accountId) applyTurnItem(item);
      };
      if (getSyncEngine()) {
        await sendChatTurn({
          chatId: PERSONAL_THREAD_ID,
          projectId: null,
          messageId,
          text,
          handlers: { onItem },
        });
      } else if (!accountId) {
        const controller = new AbortController();
        localTurn.current = controller;
        await sendLocalDevChatTurn({
          signal: controller.signal,
          executeCurrentLocalCommands: store.executeCurrentLocalCommands,
          accountId,
          chatId: PERSONAL_THREAD_ID,
          text,
          history: chat?.messages ?? [],
          workspace: store.state.folded,
          executeLocalCommands: (commands, context) =>
            store.executeLocalCommands(commands, context),
          handlers: { onItem },
        });
      } else {
        setError("Message saved locally. Connect your workspace to get a reply.");
        return;
      }
    } catch (cause) {
      if (accountRef.current !== accountId) return;
      setError(
        `Message saved. ${cause instanceof Error ? cause.message : `Could not reach ${assistantName}. Try again when connected.`}`,
      );
    } finally {
      if (accountRef.current === accountId) setBusy(false);
    }
  }

  async function onStop() {
    try {
      localTurn.current?.abort();
      if (getSyncEngine())
        await stopChatTurn({
          chatId: PERSONAL_THREAD_ID,
          turnId: turnId ?? undefined,
        });
      setBusy(false);
      setTurnId(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not stop this turn.");
    }
  }

  async function onUndo(reason: string) {
    if (!undoTarget || undoTarget !== liveChange?.batchId) return;
    try {
      const result = await store.undoBatch(liveChange.batchId, liveChange.events, reason);
      setUndoTarget(null);
      if (result.skipped.length)
        setError(
          result.skipped
            .map(
              (skip) =>
                `${skip.entityId} · ${skip.field} kept (${
                  skip.reason === "changed_since"
                    ? "edited later"
                    : skip.reason === "missing_entity"
                      ? "item unavailable"
                      : "no prior value"
                }).`,
            )
            .join("\n"),
        );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      throw cause;
    }
  }

  return (
    <Screen>
      <View style={styles.header}>
        <ScreenHeader tabTitle title={assistantName} />
      </View>
      <TaskThread
        planSetup={planSetup && focused}
        reviewAction={
          <ReviewPanel
            key={store.state.accountId ?? "offline"}
            onDiscuss={(text) =>
              setDraft((current) =>
                current.trim()
                  ? `${current}

${text}`
                  : text,
              )
            }
          />
        }
        activity={activity}
        key={store.state.accountId ?? "offline"}
        followRequest={followRequest}
        focusMessage={focusMessage}
        busy={busy}
        activeTool={activeTool}
        onSelectFollowup={(question) => {
          if (!busy && !blocked.current) void composerSubmit.current?.(question);
        }}
        activeTurn={
          streamTurnId
            ? {
                chatId: PERSONAL_THREAD_ID,
                turnId: streamTurnId,
                text: streaming,
                at: streamAt,
              }
            : undefined
        }
        footer={
          liveChange && !activity.active ? (
            <View style={styles.progress}>
              <ChangeCard
                summary={summarizeChangeEvents(
                  liveChange.events,
                  liveChange.reasons,
                  store.state.folded,
                  player.date,
                )}
                onOpenTask={taskNavigation.openTask}
                onUndo={busy ? undefined : () => setUndoTarget(liveChange.batchId)}
              />
            </View>
          ) : null
        }
      />
      {searchQuery ? (
        <ConversationSearch
          query={searchQuery}
          onClose={() => setSearchQuery(null)}
          onOpenMessage={(hit) => {
            focusNonce.current += 1;
            setFocusMessage({
              chatId: hit.chatId,
              messageId: hit.messageId,
              request: focusNonce.current,
            });
            setSearchQuery(null);
          }}
        />
      ) : null}
      <View style={styles.status}>
        {error ? (
          <Text
            accessibilityRole="alert"
            style={{ color: theme.colors.danger, fontSize: theme.type.meta }}
          >
            {error}
          </Text>
        ) : null}
        {dictation.error ? (
          <Text
            accessibilityRole="alert"
            style={{ color: theme.colors.danger, fontSize: theme.type.meta }}
          >
            {dictation.error}
          </Text>
        ) : null}
        {dictation.recording ? (
          <Text style={{ color: theme.colors.pine, fontSize: theme.type.meta }}>
            {dictation.partial
              ? dictation.partial
              : `Listening ${Math.floor(dictation.durationMillis / 1000)}s. Tap stop when you are done.`}
          </Text>
        ) : null}
        {dictation.transcribing ? (
          <Text style={{ color: theme.colors.muted, fontSize: theme.type.meta }}>
            Transcribing recording…
          </Text>
        ) : null}
      </View>
      {activity.active && !busy ? (
        <ActivityDock key={activity.active.messageId} activity={activity} />
      ) : (
        <ThreadComposer
          locked={activity.locked}
          restoreFocus={returning.current}
          value={draft}
          onChangeText={setDraft}
          onMessage={onSend}
          onSearch={setSearchQuery}
          onLocalReply={() => setFollowRequest((request) => request + 1)}
          onMic={voiceReady || dictation.recording ? () => void onMic() : undefined}
          listening={dictation.recording}
          busy={busy}
          onStop={() => void onStop()}
          tabBarPad
          submitRef={composerSubmit}
        />
      )}
      <CaptureSheet
        visible={captureOpen}
        onClose={() => setCaptureOpen(false)}
        onSend={() => {
          setCaptureOpen(false);
        }}
      />
      <UndoReasonDialog
        key={"undo-" + store.state.accountId}
        visible={!!undoTarget && undoTarget === liveChange?.batchId}
        onCancel={() => setUndoTarget(null)}
        onSubmit={onUndo}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { width: "100%", maxWidth: 760, alignSelf: "center" },
  status: {
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
    paddingHorizontal: 16,
    gap: 6,
  },
  progress: { paddingVertical: 12 },
});
