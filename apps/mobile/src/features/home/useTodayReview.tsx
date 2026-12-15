import { completionCancelled } from "../../application/completionTime";
import {
  addCalendarDays,
  isCalendarDate,
  taskDayEntryId,
  selectTodayTasks,
  taskTimingSummary,
  type MorningSuggestion,
  type Task,
} from "@yatma/core";
import { usePathname } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, TextInput, View, useWindowDimensions } from "react-native";

import { focus } from "../../ui/focus";
import {
  useMorningReviewActions,
  type AddPlacement,
  type MorningReviewAction,
} from "../../application/morningReview";
import { useMorningReviewClock } from "../../application/morningReviewClock";
import { useSyncStatus } from "../../state/syncStatusAtom";
import { getSyncEngine } from "../../sync/engine";
import { useTheme } from "../../theme/theme";
import { IconButton } from "../../ui/IconButton";
import { radius, stroke } from "../../ui/geometry";
import { useDictation } from "../dictation";
import { useStackPlayer } from "../player/PlayerProvider";
import { useTaskNavigation } from "../task/useTaskNavigation";
import {
  DayLoad,
  EmptyReviewArea,
  PlanButton,
  PlannedTaskRow,
  SuggestionRow,
} from "./ReviewPlanning";
import { useReviewDrag, type MovingTask } from "./ReviewDrag";
import { ReviewMoveDialog, type ReviewMenu } from "./ReviewMoveDialog";
import type { ReviewSlot } from "./reviewDrop";
import { interpretReview } from "./reviewSpeech";

/** Inline task planning controls for the same ordered day used by the player. */
export function useTodayReview() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const compact = width < 540;
  const player = useStackPlayer();
  const clock = useMorningReviewClock();
  const navigation = useTaskNavigation();
  const [reviewing, setReviewing] = useState(false);
  const review = useMorningReviewActions();
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<{ actions: MorningReviewAction[]; key: string } | null>(
    null,
  );
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const dictation = useDictation();
  const connected = useSyncStatus() === "connected" && !!getSyncEngine();
  const pathname = usePathname();
  const cancel = useRef(dictation.cancelRecording);
  cancel.current = dictation.cancelRecording;
  useEffect(() => {
    if (pathname !== "/today") void cancel.current().catch(() => {});
  }, [pathname]);

  const tasks = selectTodayTasks(player.state.folded, player.date, player.dayId);
  const { suggestions } = review;
  const [menu, setMenu] = useState<ReviewMenu | null>(null);
  const drag = useReviewDrag({
    today: tasks,
    suggested: suggestions,
    side: clock.futureSide,
    compact,
    reviewKey: review.reviewKey,
    disabled: busy || player.runtimeState.pending || pathname !== "/today",
    menu: (task, mode = "move") => setMenu({ task, mode }),
    drop(task, target) {
      if (target.section === "future") setMenu({ task, mode: "future" });
      else move(task, target);
    },
  });
  const updates = new Set<string>();
  for (const item of player.state.folded.reviewItems.values()) {
    if (item.source === "gmail" && item.disposition === "pending" && item.taskId)
      updates.add(item.taskId);
  }
  const yesterday = addCalendarDays(player.date, -1);
  const allocations = new Map(
    player.entries.map((entry) => [entry.taskId, entry.allocationMinutes]),
  );
  function plannedMinutes(task: Task) {
    return (
      allocations.get(task.id) ??
      task.estimateMinutes ??
      player.preferences.defaultAllocationMinutes
    );
  }
  const planned = tasks.reduce((sum, task) => sum + plannedMinutes(task), 0);
  const voiceBusy = dictation.transcribing || dictation.recording;
  const hasDraft = Boolean(text.trim() || preview);
  async function run(action: () => Promise<void>, message: string) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
      setStatus(message);
    } catch (cause) {
      if (cause === completionCancelled) return;
      setError(
        cause instanceof Error ? cause.message : "The change could not be saved. Try again.",
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function move(task: MovingTask, { section, beforeTaskId }: ReviewSlot) {
    setMenu(null);
    const actions: MorningReviewAction[] = [];
    if (section === "today" && task.section === "suggested") {
      if (task.minutes === null) {
        setError("Enter a valid estimate before adding this task to today.");
        return;
      }
      actions.push({ kind: "add", taskId: task.id, minutes: task.minutes });
    }
    actions.push({
      kind: section === "today" ? "before" : "suggest",
      taskId: task.id,
      beforeTaskId,
    });
    const message =
      section === task.section
        ? "Order updated."
        : section === "today"
          ? "Task added to today."
          : "Task moved to suggestions.";
    void run(() => review.apply(actions, task.reviewKey), message);
  }

  function add(task: MovingTask, placement: AddPlacement) {
    if (task.minutes === null) return;
    setMenu(null);
    const action: MorningReviewAction = {
      kind: "add",
      taskId: task.id,
      minutes: task.minutes,
      placement,
    };
    const message =
      placement === "now"
        ? "Timer started."
        : placement === "next"
          ? "Task set next."
          : "Task added to today.";
    void run(() => review.apply([action], task.reviewKey), message);
  }

  function cancelTask(task: MovingTask, reason: string) {
    setMenu(null);
    void run(
      () => review.apply([{ kind: "cancel", taskId: task.id, reason }], task.reviewKey),
      task.title + " cancelled.",
    );
  }

  function defer(task: MovingTask, date: string | null) {
    if (!date || !isCalendarDate(date) || date <= player.date)
      throw new Error("Choose a date after today.");
    setMenu(null);
    void run(
      () => review.apply([{ kind: "defer", taskId: task.id, date }], task.reviewKey),
      `${task.title} moved to ${date}.`,
    );
  }

  async function onMic() {
    if (inFlight.current || dictation.transcribing) return;
    const engine = getSyncEngine();
    if (!engine) {
      setError(
        "Connect transcription to use the microphone. You can type or review using the task controls.",
      );
      return;
    }
    setError("");
    setPreview(null);
    try {
      const result = await dictation.toggle((method, payload) =>
        engine.client.callRpc(method, payload),
      );
      if (result) {
        if (!result.text.trim())
          setError("No speech was detected. Try again or type your changes.");
        else
          setText((prior) => (prior.trim() ? prior.trimEnd() + "; " + result.text : result.text));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not transcribe the recording.");
    }
  }

  function previewChanges() {
    setError("");
    try {
      setPreview({ actions: interpretReview(text, tasks, suggestions), key: review.reviewKey });
    } catch (cause) {
      setPreview(null);
      setError(cause instanceof Error ? cause.message : "Could not understand these changes.");
    }
  }

  function clearDraft() {
    setText("");
    setPreview(null);
    setError("");
    dictation.clearError();
  }

  function taskName(id: string) {
    return [...tasks, ...suggestions].find((task) => task.id === id)?.title ?? "Unavailable task";
  }

  function describe(action: MorningReviewAction) {
    const name = taskName(action.taskId);
    switch (action.kind) {
      case "done":
        return `Complete ${name}`;
      case "tomorrow":
        return `Move ${name} to tomorrow`;
      case "next_week":
        return `Move ${name} to next Monday`;
      case "cancel":
        return `Cancel ${name}`;
      case "allocate":
        return `Plan ${action.minutes} min for ${name}`;
      case "add":
        return `Add ${name} to today`;
      case "remove":
        return `Remove ${name} from today`;
      case "first":
        return `Put ${name} first`;
      case "suggest":
        return `Move ${name} to Suggested for today`;
      case "defer":
        return `Move ${name} to ${action.date}`;
      case "before":
        return action.beforeTaskId === null
          ? `Put ${name} last`
          : `Move ${name} before ${taskName(action.beforeTaskId)}`;
      case "up":
        return `Move ${name} up`;
      case "down":
        return `Move ${name} down`;
    }
  }

  function suggestion(task: MorningSuggestion) {
    const entry = player.state.folded.dayEntries.get(taskDayEntryId(player.dayId, task.id));
    return (
      <SuggestionRow
        drag={drag}
        key={task.id + task.updatedAt}
        task={task}
        yesterday={yesterday}
        available={clock.budget - planned}
        initialMinutes={
          entry?.allocationMinutes ??
          task.estimateMinutes ??
          player.preferences.defaultAllocationMinutes
        }
        disabled={busy}
        open={() => navigation.openTask(task.id, undefined, task.messages ? "updates" : undefined)}
        apply={(action, message) => void run(() => review.apply([action]), message)}
      />
    );
  }

  function plannedRow(task: Task) {
    const index = tasks.findIndex((row) => row.id === task.id);
    return (
      <PlannedTaskRow
        key={task.id}
        drag={drag}
        task={task}
        first={index === 0}
        last={index === tasks.length - 1}
        minutes={plannedMinutes(task)}
        reviewing={reviewing}
        disabled={busy}
        hasUpdates={updates.has(task.id)}
        running={player.active?.taskId === task.id}
        open={() =>
          navigation.openTask(task.id, undefined, updates.has(task.id) ? "updates" : undefined)
        }
        apply={(action, message) => void run(() => review.apply([action]), message)}
      />
    );
  }

  function planButton(task: Task) {
    return (
      <PlanButton
        drag={drag}
        running={player.active?.taskId === task.id}
        item={{
          id: task.id,
          title: task.title,
          section: "today",
          minutes: plannedMinutes(task),
          reviewKey: review.reviewKey,
        }}
      />
    );
  }

  const header = (
    <View style={{ gap: 12 }}>
      {clock.error ? (
        <View>
          <Text accessibilityRole="alert" style={{ color: colors.ink }}>
            {clock.error}
          </Text>
          <ReviewButton
            label="Retry morning review settings"
            onPress={() => void Promise.resolve(clock.retry()).catch(() => {})}
          />
        </View>
      ) : null}

      {reviewing ? (
        <DayLoad
          planned={planned}
          budget={clock.budget}
          timing={taskTimingSummary(player.state.folded.tasks.values())}
          disabled={busy}
          setBudget={(minutes) => void run(() => clock.setBudget(minutes), "Available time saved.")}
        />
      ) : null}
    </View>
  );
  const footer = (
    <View style={{ gap: 12 }}>
      {reviewing && !tasks.length ? (
        <EmptyReviewArea section="today" drag={drag} hasSuggestions={suggestions.length > 0} />
      ) : null}
      {suggestions.length || reviewing || drag.moving ? (
        <>
          <View {...drag.layout("suggested")} style={{ marginTop: 24, marginBottom: 8 }}>
            <Text role="heading" style={{ color: colors.ink, fontSize: 19, fontWeight: "600" }}>
              Suggested for today
            </Text>
          </View>
          {suggestions.length ? (
            suggestions.map(suggestion)
          ) : (
            <EmptyReviewArea section="suggested" drag={drag} />
          )}
        </>
      ) : null}

      {reviewing ? (
        <View style={{ gap: 12 }}>
          <Text role="heading" style={{ color: colors.ink, fontSize: 19, fontWeight: "600" }}>
            Talk through your list
          </Text>
          <View
            {...focus.frame}
            style={{
              flexDirection: "row",
              gap: 8,
              alignItems: "center",
              padding: 8,
              borderWidth: stroke.outline,
              borderColor: colors.inputBorder,
              backgroundColor: colors.surface,
              borderRadius: radius.card,
            }}
          >
            <TextInput
              accessibilityLabel="Review transcript"
              multiline
              value={text}
              editable={!busy}
              placeholder="Try “Move Payroll first”"
              placeholderTextColor={colors.muted}
              onChangeText={(value) => {
                setText(value);
                setPreview(null);
              }}
              style={{
                color: colors.ink,
                flex: 1,
                minWidth: 0,
                fontSize: 16,
                padding: 8,
                minHeight: 48,
                borderRadius: radius.control,
              }}
            />
            {connected ? (
              <IconButton
                name={dictation.recording ? "stop-circle-outline" : "mic-outline"}
                accessibilityLabel={dictation.recording ? "Stop recording" : "Record review"}
                tooltip="Record with connected transcription"
                style={{ minWidth: 48, minHeight: 48, backgroundColor: colors.pineSoft }}
                color={colors.pine}
                disabled={dictation.transcribing || busy}
                onPress={() => void onMic()}
              />
            ) : null}
          </View>
          {voiceBusy ? (
            <View style={{ flexDirection: "row", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <ReviewButton
                label="Cancel recording"
                onPress={() =>
                  void dictation
                    .cancelRecording()
                    .catch(() => setError("Could not cancel recording."))
                }
              />
              <Text accessibilityLiveRegion="polite" style={{ color: colors.muted }}>
                {dictation.recording ? "Recording" : "Transcribing"}
              </Text>
            </View>
          ) : null}
          {preview ? (
            <View style={{ gap: 5 }}>
              {preview.actions.map((action, index) => (
                <Text key={index} style={{ color: colors.ink }}>
                  {describe(action)}
                </Text>
              ))}
              {preview.key === review.reviewKey ? (
                <ReviewButton
                  primary
                  label="Apply changes"
                  disabled={busy || voiceBusy}
                  onPress={() =>
                    void run(async () => {
                      await review.apply(preview.actions, preview.key);
                      clearDraft();
                    }, "Changes saved.")
                  }
                />
              ) : (
                <>
                  <Text accessibilityLiveRegion="polite" style={{ color: colors.muted }}>
                    Today's plan changed.
                  </Text>
                  <ReviewButton
                    label="Refresh preview"
                    disabled={busy || voiceBusy}
                    onPress={previewChanges}
                  />
                </>
              )}
            </View>
          ) : hasDraft ? (
            <ReviewButton
              label="Preview changes"
              disabled={busy || voiceBusy}
              onPress={previewChanges}
            />
          ) : null}
          {hasDraft ? (
            <ReviewButton label="Discard draft" disabled={busy || voiceBusy} onPress={clearDraft} />
          ) : null}
        </View>
      ) : null}
      {error || dictation.error ? (
        <Text accessibilityRole="alert" style={{ color: colors.ink }}>
          {error || dictation.error}
        </Text>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
        {reviewing ? (
          <ReviewButton
            primary
            label="Finish review"
            disabled={busy || voiceBusy || hasDraft}
            onPress={() =>
              void run(async () => {
                await dictation.cancelRecording();
                await clock.finish();
                setReviewing(false);
              }, "Review complete.")
            }
          />
        ) : null}
        {review.canUndo ? (
          <ReviewButton
            label="Undo"
            disabled={busy}
            onPress={() => void run(review.undo, "Change undone.")}
          />
        ) : null}
      </View>
      <Text accessibilityLiveRegion="polite" style={{ color: colors.muted }}>
        {status}
      </Text>
    </View>
  );
  const dialog = menu ? (
    <ReviewMoveDialog
      {...menu}
      date={player.date}
      playing={player.active?.dayId === player.dayId ? player.active.title : undefined}
      add={(placement) => add(menu.task, placement)}
      remove={() => {
        setMenu(null);
        void run(
          () => review.apply([{ kind: "remove", taskId: menu.task.id }], menu.task.reviewKey),
          "Task unscheduled.",
        );
      }}
      cancelTask={(reason) => cancelTask(menu.task, reason)}
      rows={menu.task.section === "today" ? tasks : suggestions}
      move={(slot) => move(menu.task, slot)}
      defer={(value) => defer(menu.task, value)}
      close={() => setMenu(null)}
    />
  ) : null;
  function startReview() {
    setStatus("");
    setReviewing(true);
  }
  return {
    drag,
    reviewing,
    header,
    footer,
    dialog,
    startReview,
    reviewDue: clock.due,
    reviewReady: clock.ready,
    plannedRow,
    planButton,
    updates,
  };
}

function ReviewButton(props: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
}) {
  const { colors, touch } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={props.disabled}
      onPress={props.onPress}
      style={({ pressed }) => ({
        minHeight: touch,
        alignSelf: "flex-start",
        justifyContent: "center",
        paddingHorizontal: 14,
        borderRadius: 8,
        opacity: props.disabled ? 0.5 : pressed ? 0.75 : 1,
        backgroundColor: props.primary ? colors.pine : colors.wash,
      })}
    >
      <Text style={{ color: props.primary ? colors.onPine : colors.ink, fontWeight: "600" }}>
        {props.label}
      </Text>
    </Pressable>
  );
}
