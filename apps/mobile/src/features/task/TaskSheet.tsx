import { Ionicons } from "@expo/vector-icons";
import { DescriptionInput } from "../../ui/DescriptionInput";
import { TaskUpdates } from "./TaskUpdates";
import { ImageUploadButton } from "./ImageUploadButton";
import type { ProjectId, TaskStatus, TaskPriority } from "@yatma/core";
import { ProjectId as ProjectIdSchema, TaskId as TaskIdSchema } from "@yatma/core";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { focus } from "../../ui/focus";
import {
  addCalendarDays,
  hasReply,
  isOpenTask,
  localCalendarDate,
  scheduledDateForPreset,
  type SchedulePreset,
} from "@yatma/core";
import { planReplyFollowUp, type ReplyChoice } from "../../application/replyFollowUp";
import { ChoiceMenu } from "../../ui/ChoiceMenu";
import { TaskTodosEditor } from "./TaskTodosEditor";
import { TaskCover } from "./TaskCover";
import { TaskMetadata } from "./TaskMetadata";
import { MinutesField } from "../today/TodayControls";
import { useTaskInteraction } from "./useTaskInteraction";
import { useTaskNavigation } from "./useTaskNavigation";
import { useStackPlayer } from "../player/PlayerProvider";
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { useAppStore, useFoldedState } from "../../state/atoms";
import {
  mergeSpokenTaskPatch,
  parseSpokenTaskUpdate,
  spokenTaskChanges,
  type BatchCommand,
  type Event,
  type SpokenTaskPatch,
} from "@yatma/core";
import { useDictation, useVoiceReady } from "../dictation";
import {
  interpretUnmatched,
  probeLocalLanguage,
  suggestLocalReview,
  type TaskReviewSuggestion,
} from "../dictation/localSpeech";
import { getSyncEngine } from "../../sync/engine";
import {
  selectActiveProjects,
  selectProject,
  selectTask,
  selectTaskHistory,
} from "../../state/selectors";
import { useTheme } from "../../theme/theme";
import { DateEditor, IconButton, Row, Screen } from "../../ui";
import { radius, stroke } from "../../ui/geometry";

const STATUSES: readonly TaskStatus[] = ["todo", "in_progress", "done", "cancelled"];

/** Task detail: editable fields, project, history, Discuss → chat. */
export function TaskSheet(props: { readonly closeButton?: ReactNode }) {
  const { id, section } = useLocalSearchParams<{ id: string; section?: string }>();
  const router = useRouter();
  const theme = useTheme();
  const folded = useFoldedState();
  const store = useAppStore();
  const interaction = useTaskInteraction(id ?? "t_00000000");
  const navigation = useTaskNavigation();
  const player = useStackPlayer();
  const { updateTask } = store;
  const task = id ? selectTask(folded, id) : undefined;
  const project = task?.projectId ? selectProject(folded, task.projectId) : undefined;
  const projects = selectActiveProjects(folded);
  const history = id ? selectTaskHistory(folded, id) : [];

  const [draftKey, setDraftKey] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const notesRevision = useRef(0);
  const [notesStatus, setNotesStatus] = useState<"saving" | "saved" | "failed" | null>(null);
  const [notes, setNotes] = useState("");
  const [showCoverOptions, setShowCoverOptions] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [reported, setReported] = useState<string | null>(null);
  const [estimate, setEstimate] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const dictation = useDictation();
  const voiceReady = useVoiceReady();
  useEffect(() => {
    let active = true;
    void probeLocalLanguage().then((status) => {
      if (active) setLanguageReady(status.state === "ready");
    });
    return () => {
      active = false;
    };
  }, []);
  const [spoken, setSpoken] = useState<SpokenTaskPatch | null>(null);
  const [spokenBatch, setSpokenBatch] = useState<{
    readonly batchId: string;
    readonly events: readonly Event[];
  } | null>(null);
  const [narrationError, setNarrationError] = useState<string | null>(null);
  const [reviewSuggestion, setReviewSuggestion] = useState<TaskReviewSuggestion | null>(null);
  const [languageReady, setLanguageReady] = useState(false);

  if (task && draftKey !== task.id) {
    setDraftKey(task.id);
    setReplyError(null);
    setReported(null);
    setTitle(task.title);
    setNotesStatus(null);
    setNotes(task.notes ?? "");
    setShowCoverOptions(false);
    setImageUrl(task.imageUrl ?? "");
    setEstimate(task.estimateMinutes == null ? "" : String(task.estimateMinutes));
    setFieldError(null);
    setSpoken(null);
    setSpokenBatch(null);
    setNarrationError(null);
    setReviewSuggestion(null);
  }

  if (!task) {
    return (
      <Screen edges={["bottom"]}>
        <View style={{ alignItems: "flex-end", paddingHorizontal: 16 }}>{props.closeButton}</View>
        <View style={styles.centered}>
          <Text style={{ color: theme.colors.muted }}>Task not found</Text>
        </View>
      </Screen>
    );
  }

  const inputStyle = {
    color: theme.colors.ink,
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.inputBorder,
    borderWidth: stroke.outline,
    borderRadius: radius.control,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 44,
    fontSize: 16,
  };
  const currentTask = task;
  const todayEntry = player.entries.find((entry) => entry.taskId === task.id);
  const taskId = TaskIdSchema.make(currentTask.id);
  const today = localCalendarDate(new Date());
  const sunday = scheduledDateForPreset(today, "this_week")!;
  const scheduleGroup = !currentTask.scheduledDate
    ? "later"
    : currentTask.scheduledDate === today
      ? "today"
      : currentTask.scheduledDate > today && currentTask.scheduledDate <= sunday
        ? "this_week"
        : currentTask.scheduledDate > sunday &&
            currentTask.scheduledDate <= addCalendarDays(sunday, 7)
          ? "next_week"
          : null;

  const replied = hasReply(currentTask, folded.reviewItems.values());

  async function setReplyFollowUp(choice: ReplyChoice) {
    const now = Date.now();
    setReplyError(null);
    try {
      await store.executeCurrentLocalCommands((snapshot) =>
        planReplyFollowUp(snapshot, currentTask, choice, player.date, now),
      );
    } catch (cause) {
      setReplyError(cause instanceof Error ? cause.message : "Could not update the follow-up.");
    }
  }

  async function saveScheduling(fields: {
    priority?: TaskPriority | null;
    scheduledDate?: string | null;
  }) {
    setFieldError(null);
    try {
      if (fields.scheduledDate !== undefined)
        await player.daily.scheduleTask(taskId, fields.scheduledDate, player.date, player.timezone);
      else await updateTask({ taskId, ...fields });
    } catch (cause) {
      setFieldError(cause instanceof Error ? cause.message : "Could not save scheduling.");
    }
  }
  async function schedule(preset: SchedulePreset) {
    await saveScheduling({
      scheduledDate: scheduledDateForPreset(localCalendarDate(new Date()), preset),
    });
  }

  async function savePlanningFields() {
    const minutes = estimate.trim() ? Number(estimate) : null;
    if (minutes !== null && !(minutes > 0 && minutes <= 1440)) {
      setFieldError("Use an estimate between 1 and 1440 minutes, or leave it blank.");
      return;
    }
    setFieldError(null);
    try {
      await updateTask({
        taskId,
        estimateMinutes: minutes,
      });
    } catch (cause) {
      setFieldError(cause instanceof Error ? cause.message : "Could not save task details.");
    }
  }

  async function saveReportedTime() {
    if (reported === null) return;
    const actualMinutes = Number(reported.replace(",", "."));
    if (!Number.isFinite(actualMinutes) || actualMinutes <= 0) {
      setFieldError("Enter the actual time in minutes.");
      return;
    }
    try {
      await store.executeCurrentLocalCommands((snapshot) => {
        const latest = snapshot.tasks.get(taskId);
        if (
          latest?.status !== "done" ||
          latest.deletedAt ||
          latest.actualMinutes !== currentTask.actualMinutes
        )
          throw new Error("Task changed. Check the latest time before saving.");
        return [{ type: "task.update", input: { taskId, actualMinutes } }];
      });
      setReported(null);
      setFieldError(null);
    } catch (cause) {
      setFieldError(cause instanceof Error ? cause.message : "Could not save reported time.");
    }
  }

  async function toggleTodaySchedule() {
    if (adding) return;
    setAdding(true);
    setFieldError(null);
    try {
      if (currentTask.scheduledDate === player.date)
        await player.daily.scheduleTask(taskId, null, player.date, player.timezone);
      else await player.daily.scheduleTask(taskId, player.date, player.date, player.timezone);
    } catch (cause) {
      setFieldError(cause instanceof Error ? cause.message : "Could not update task scheduling.");
    } finally {
      setAdding(false);
    }
  }

  async function saveTitle() {
    const next = title.trim();
    if (!next || next === currentTask.title) {
      setTitle(currentTask.title);
      return;
    }
    await updateTask({ taskId, title: next });
  }

  async function saveNotes() {
    if (notes === (currentTask.notes ?? "")) return;
    const revision = ++notesRevision.current;
    setNotesStatus("saving");
    try {
      await updateTask({ taskId, notes });
      if (revision === notesRevision.current) setNotesStatus("saved");
    } catch {
      if (revision === notesRevision.current) setNotesStatus("failed");
    }
  }

  async function saveImageUrl() {
    const next = imageUrl.trim();
    const current = currentTask.imageUrl ?? "";
    if (next === current) return;
    if (next && !/^https:\/\/[^\s/]+(?:\/\S*)?$/.test(next)) {
      setFieldError("Use an https image URL, or leave this blank.");
      setImageUrl(current);
      return;
    }
    setFieldError(null);
    await updateTask({ taskId, imageUrl: next === "" ? null : next });
  }

  async function setStatus(status: TaskStatus) {
    if (status === currentTask.status) return;
    try {
      await interaction.setStatus(status);
    } catch {
      /* Shared error is rendered below. */
    }
  }

  async function setProject(projectId: ProjectId | null) {
    if (projectId === currentTask.projectId) return;
    await updateTask({ taskId, projectId });
  }

  async function deleteTask() {
    if (deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await updateTask({ taskId, deleted: true });
      navigation.closeTask();
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : "Could not delete the task.");
    } finally {
      setDeleting(false);
    }
  }

  async function recoverTask() {
    try {
      if (!currentTask.deletedAt) {
        await interaction.setStatus("todo");
        return;
      }
      await store.executeLocalCommands([
        {
          type: "task.update",
          input: {
            taskId,
            ...(currentTask.deletedAt ? { deleted: false } : {}),
            ...(currentTask.status === "done" ? { status: "todo" as const } : {}),
            reason: currentTask.deletedAt ? "Restored task" : "Reopened task",
          },
        },
      ]);
    } catch (error) {
      Alert.alert("Could not recover task", error instanceof Error ? error.message : "Try again.");
    }
  }

  async function onNarrate() {
    if (dictation.transcribing) return;
    dictation.clearError();
    setNarrationError(null);
    try {
      const engine = getSyncEngine();
      const result = await dictation.toggle(
        engine ? (method, payload) => engine.client.callRpc(method, payload) : undefined,
      );
      if (!result) return;
      if (!result.text.trim()) {
        setNarrationError("No speech was transcribed. Try again.");
        return;
      }
      const today = localCalendarDate(new Date());
      let patch = parseSpokenTaskUpdate(result.text, today);
      if (patch.unmatched.length > 0 && (await probeLocalLanguage()).state === "ready") {
        const extra = await interpretUnmatched(patch.unmatched, today);
        patch = mergeSpokenTaskPatch(patch, extra);
      }
      setSpoken(patch);
      if (patch.title !== undefined) setTitle(patch.title);
      if (patch.notes !== undefined) setNotes(patch.notes);
      if (patch.estimateMinutes !== undefined) {
        setEstimate(patch.estimateMinutes == null ? "" : String(patch.estimateMinutes));
      }
      if (patch.commit && patch.unmatched.length === 0) await saveSpoken(patch);
    } catch (cause) {
      setNarrationError(cause instanceof Error ? cause.message : "Could not read that update.");
    }
  }

  async function saveSpoken(patch: SpokenTaskPatch) {
    if (patch.unmatched.length > 0) {
      setNarrationError("Fix or drop the phrases under Not applied before updating.");
      return;
    }
    const changes = spokenTaskChanges(patch, localCalendarDate(new Date()));
    if (Object.keys(changes).length === 0) {
      setNarrationError("No task fields were recognised.");
      return;
    }
    const commands: BatchCommand[] = [
      { type: "task.update", input: { taskId, ...changes, reason: "Spoken update" } },
    ];
    if (changes.scheduledDate !== undefined) {
      commands.push({ type: "day.ensure", date: player.date, timezone: player.timezone });
    }
    try {
      const result = await store.executeLocalCommands(commands);
      const batchId = result.events[0]?.batch;
      setSpoken(null);
      setSpokenBatch(batchId ? { batchId, events: result.events } : null);
    } catch (cause) {
      setNarrationError(cause instanceof Error ? cause.message : "Could not save the spoken update.");
    }
  }

  function cancelSpoken() {
    setSpoken(null);
    setTitle(currentTask.title);
    setNotes(currentTask.notes ?? "");
    setEstimate(currentTask.estimateMinutes == null ? "" : String(currentTask.estimateMinutes));
    setNarrationError(null);
    void dictation.cancelRecording();
  }

  async function suggestReview() {
    const suggestion = await suggestLocalReview({
      title: currentTask.title,
      notes: currentTask.notes ?? "",
      estimateMinutes: currentTask.estimateMinutes ?? null,
    });
    if (!suggestion) {
      setNarrationError("The on-device language model could not suggest a change.");
      return;
    }
    setReviewSuggestion(suggestion);
  }

  async function acceptReview() {
    if (!reviewSuggestion) return;
    const input = {
      taskId,
      reason: "Accepted local review",
      ...(reviewSuggestion.title ? { title: reviewSuggestion.title } : {}),
      ...(reviewSuggestion.notes !== undefined ? { notes: reviewSuggestion.notes } : {}),
      ...(reviewSuggestion.estimateMinutes !== undefined
        ? { estimateMinutes: reviewSuggestion.estimateMinutes }
        : {}),
    };
    try {
      await store.updateTask(input);
      setReviewSuggestion(null);
    } catch (cause) {
      setNarrationError(cause instanceof Error ? cause.message : "Could not save the suggestion.");
    }
  }

  async function undoSpoken() {
    if (!spokenBatch) return;
    try {
      await store.undoBatch(spokenBatch.batchId, spokenBatch.events, "Undo spoken update");
      setSpokenBatch(null);
    } catch (cause) {
      setNarrationError(cause instanceof Error ? cause.message : "Could not undo the spoken update.");
    }
  }

  return (
    <Screen edges={["bottom"]}>
      <View style={[styles.header, { borderColor: theme.colors.line }]}>
        <Text
          accessibilityRole="header"
          style={{ flex: 1, color: theme.colors.ink, fontSize: 18, fontWeight: "600" }}
        >
          {currentTask.taskCode ?? "Task"}
        </Text>
        <IconButton
          name="chatbubble-outline"
          accessibilityLabel="Discuss task"
          tooltip="Discuss"
          onPress={() =>
            router.dismissTo({ pathname: "/chat", params: { taskId: currentTask.id } })
          }
        />
        {isOpenTask(currentTask) ? (
          <IconButton
            name="today-outline"
            accessibilityLabel={
              currentTask.scheduledDate === player.date
                ? "Unschedule from Today"
                : "Schedule for today"
            }
            color={currentTask.scheduledDate === player.date ? theme.colors.pine : undefined}
            disabled={adding}
            onPress={() => void toggleTodaySchedule()}
          />
        ) : null}
        {!currentTask.deletedAt ? (
          <IconButton
            name="trash-outline"
            accessibilityLabel="Delete task"
            disabled={deleting}
            onPress={() => void deleteTask()}
          />
        ) : null}
        {voiceReady || dictation.recording ? (
          <IconButton
            name={dictation.recording ? "stop-circle-outline" : "mic-outline"}
            accessibilityLabel="Narrate changes to this task"
            disabled={dictation.transcribing}
            onPress={() => void onNarrate()}
          />
        ) : null}
        {props.closeButton}
      </View>
      {voiceReady ? (
        <Text style={{ color: theme.colors.muted, paddingHorizontal: 20, paddingTop: 8 }}>
          Say the label, then the answer. Say update to save. Task name. Description. Estimate. Priority. Scheduled date. Due date. Status.
        </Text>
      ) : null}
      {dictation.recording ? (
        <Text style={{ color: theme.colors.pine, paddingHorizontal: 20, paddingTop: 8 }}>
          {dictation.partial || "Listening"}
        </Text>
      ) : null}
      {spoken ? (
        <View style={{ paddingHorizontal: 20, paddingTop: 8, gap: 6 }}>
          {spoken.unmatched.length ? (
            <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
              Not applied: {spoken.unmatched.join("; ")}
            </Text>
          ) : null}
          <View style={{ flexDirection: "row", gap: 12 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Update task from speech"
              disabled={spoken.unmatched.length > 0}
              onPress={() => void saveSpoken(spoken)}
            >
              <Text style={{ color: theme.colors.pine, fontWeight: "600" }}>Update</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Cancel spoken update" onPress={cancelSpoken}>
              <Text style={{ color: theme.colors.muted }}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      {spokenBatch ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Undo spoken update"
          onPress={() => void undoSpoken()}
          style={{ paddingHorizontal: 20, paddingTop: 8 }}
        >
          <Text style={{ color: theme.colors.pine }}>Undo spoken update</Text>
        </Pressable>
      ) : null}
      {languageReady ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Review this task locally"
          onPress={() => void suggestReview()}
          style={{ paddingHorizontal: 20, paddingTop: 8 }}
        >
          <Text style={{ color: theme.colors.pine }}>Review locally</Text>
        </Pressable>
      ) : null}
      {reviewSuggestion ? (
        <View style={{ paddingHorizontal: 20, paddingTop: 8, gap: 6 }}>
          <Text style={{ color: theme.colors.ink }}>{reviewSuggestion.note}</Text>
          {reviewSuggestion.title ? (
            <Text style={{ color: theme.colors.muted }}>Task name: {reviewSuggestion.title}</Text>
          ) : null}
          {reviewSuggestion.notes !== undefined ? (
            <Text style={{ color: theme.colors.muted }}>Description: {reviewSuggestion.notes}</Text>
          ) : null}
          {reviewSuggestion.estimateMinutes !== undefined ? (
            <Text style={{ color: theme.colors.muted }}>
              Estimate: {reviewSuggestion.estimateMinutes ?? "none"}
            </Text>
          ) : null}
          <View style={{ flexDirection: "row", gap: 12 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Accept local review" onPress={() => void acceptReview()}>
              <Text style={{ color: theme.colors.pine, fontWeight: "600" }}>Accept</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Discard local review"
              onPress={() => setReviewSuggestion(null)}
            >
              <Text style={{ color: theme.colors.muted }}>Discard</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      {narrationError || dictation.error ? (
        <Text accessibilityRole="alert" style={{ color: theme.colors.danger, paddingHorizontal: 20 }}>
          {narrationError ?? dictation.error}
        </Text>
      ) : null}
      {deleteError ? (
        <Text
          accessibilityRole="alert"
          style={{ color: theme.colors.danger, paddingHorizontal: 20 }}
        >
          {deleteError}
        </Text>
      ) : null}
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: theme.space.screenX,
          paddingBottom: 32,
        }}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
      >
        {section === "updates" ? <TaskUpdates taskId={task.id} /> : null}
        <Text style={[styles.label, { color: theme.colors.ink }]}>Task name</Text>
        <DescriptionInput
          minLines={1}
          lineHeight={28}
          submitBehavior="blurAndSubmit"
          accessibilityLabel="Task name"
          value={title}
          onChangeText={(value) => setTitle(value.replace(/[\r\n]+/g, " "))}
          onBlur={() => void saveTitle()}
          style={[inputStyle, { fontSize: 22, fontWeight: "600" }]}
          placeholder="Title"
          placeholderTextColor={theme.colors.muted}
        />

        <View style={{ marginTop: 8 }}>
          <TaskMetadata task={currentTask} />
        </View>
        {isOpenTask(currentTask) ? (
          <View style={{ marginTop: 8 }}>
            <ChoiceMenu
              field
              label={currentTask.replyFollowUp ? "Manage follow-up" : "Set a follow-up"}
              groups={[
                {
                  title: "Take off today's plan and suggest a follow-up if there's no reply",
                  options: [
                    { label: "Follow up in 1 week", onPress: () => void setReplyFollowUp(7) },
                    { label: "Follow up in 2 weeks", onPress: () => void setReplyFollowUp(14) },
                  ],
                },
                ...(currentTask.replyFollowUp
                  ? [
                      {
                        options: [
                          ...(!replied
                            ? [
                                {
                                  label: "Reply received",
                                  onPress: () => void setReplyFollowUp("received"),
                                },
                              ]
                            : []),
                          {
                            label: "Clear follow-up",
                            onPress: () => void setReplyFollowUp("clear"),
                          },
                        ],
                      },
                    ]
                  : []),
              ]}
            />
            {replyError ? (
              <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
                {replyError}
              </Text>
            ) : null}
          </View>
        ) : null}
        {todayEntry ? (
          <MinutesField
            label="Today's allocation (minutes)"
            value={todayEntry.allocationMinutes}
            disabled={player.runtimeState.pending}
            onSave={(allocationMinutes) =>
              player.runtime.execute([
                { type: "day.update", entryId: todayEntry.id, set: { allocationMinutes } },
              ])
            }
          />
        ) : null}
        {player.runtimeState.error ? (
          <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
            {player.runtimeState.error}
          </Text>
        ) : null}
        {!isOpenTask(currentTask) ? (
          <Pressable
            style={[styles.discuss, { backgroundColor: theme.colors.pine, marginTop: 16 }]}
            onPress={() => void recoverTask()}
          >
            <Text
              style={{ color: theme.colors.onPine, fontWeight: "600", fontSize: theme.type.row }}
            >
              {currentTask.deletedAt ? "Restore task" : "Reopen task"}
            </Text>
          </Pressable>
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", gap: 8 }}>
          <Text style={[styles.label, { color: theme.colors.ink }]}>Description</Text>
          {notesStatus ? (
            <Text
              accessibilityLiveRegion="polite"
              style={{
                fontSize: theme.type.meta,
                color: notesStatus === "failed" ? theme.colors.danger : theme.colors.muted,
              }}
            >
              {notesStatus === "failed"
                ? "Could not save. Edit to retry."
                : notesStatus === "saving"
                  ? "Saving…"
                  : "Description saved"}
            </Text>
          ) : null}
        </View>
        <DescriptionInput
          accessibilityLabel="Task description"
          value={notes}
          onChangeText={(value) => {
            notesRevision.current++;
            setNotesStatus(null);
            setNotes(value);
          }}
          onBlur={() => void saveNotes()}
          style={inputStyle}
          placeholder="Add a description"
          placeholderTextColor={theme.colors.muted}
        />

        <TaskTodosEditor
          key={currentTask.id}
          todos={currentTask.todos ?? []}
          onSave={(todos) => updateTask({ taskId, todos })}
        />

        <Text style={[styles.label, { color: theme.colors.ink }]}>Original estimate (minutes)</Text>
        <TextInput
          accessibilityLabel="Original task estimate in minutes"
          value={estimate}
          onChangeText={setEstimate}
          keyboardType="decimal-pad"
          onBlur={() => void savePlanningFields()}
          placeholder="No estimate"
          placeholderTextColor={theme.colors.muted}
          style={inputStyle}
        />
        {currentTask.status === "done" && !currentTask.deletedAt ? (
          <>
            <Text style={[styles.label, { color: theme.colors.ink }]}>Actual time (minutes)</Text>
            <TextInput
              accessibilityLabel="Reported task time in minutes"
              value={reported ?? String(currentTask.actualMinutes ?? "")}
              onChangeText={setReported}
              keyboardType="decimal-pad"
              onBlur={() => void saveReportedTime()}
              placeholder="No time reported"
              placeholderTextColor={theme.colors.muted}
              style={inputStyle}
            />
          </>
        ) : null}
        <Text style={[styles.label, { color: theme.colors.ink }]}>Priority</Text>
        <ChoiceMenu
          field
          label={
            currentTask.priority
              ? currentTask.priority[0]!.toUpperCase() + currentTask.priority.slice(1)
              : "No priority"
          }
          accessibilityLabel="Task priority"
          groups={[
            {
              options: ([null, "high", "medium", "low"] as const).map((priority) => ({
                label: priority ? priority[0]!.toUpperCase() + priority.slice(1) : "No priority",
                selected: (currentTask.priority ?? null) === priority,
                onPress: () => void saveScheduling({ priority }),
              })),
            },
          ]}
        />
        <Text style={[styles.label, { color: theme.colors.ink }]}>Scheduled date</Text>
        <View style={styles.choiceRow}>
          {(
            [
              ["today", "Today"],
              ["this_week", "This week"],
              ["next_week", "Next week"],
              ["later", "Later"],
            ] as const
          ).map(([preset, label]) => (
            <Choice
              key={preset}
              label={label}
              active={scheduleGroup === preset}
              onPress={() => void schedule(preset)}
            />
          ))}
        </View>
        <View style={{ marginTop: 8 }}>
          <DateEditor
            label="Scheduled date"
            value={currentTask.scheduledDate ?? null}
            onSave={(scheduledDate) =>
              player.daily.scheduleTask(taskId, scheduledDate, player.date, player.timezone)
            }
            clearable
            showQuickChoices={false}
          />
        </View>
        <Text style={{ color: theme.colors.muted, fontSize: 12, marginTop: 6 }}>
          When you plan to work on this. This week picks Sunday; next week picks Monday.
        </Text>
        {fieldError ? (
          <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
            {fieldError}
          </Text>
        ) : null}
        <Text style={[styles.label, { color: theme.colors.ink }]}>Due date</Text>
        <Text style={{ color: theme.colors.muted, fontSize: 12, marginBottom: 8 }}>
          An optional deadline, separate from when you plan to work.
        </Text>
        <DateEditor
          showQuickChoices={false}
          value={currentTask.dueDate}
          onSave={(dueDate) => updateTask({ taskId, dueDate })}
        />

        <Text style={[styles.label, { color: theme.colors.ink }]}>Status</Text>
        <View style={styles.choiceRow}>
          {STATUSES.map((status) => (
            <Choice
              key={status}
              label={status.replace("_", " ")}
              active={currentTask.status === status}
              onPress={() => void setStatus(status)}
              disabled={interaction.pending || currentTask.deletedAt !== null}
            />
          ))}
        </View>

        {interaction.error ? (
          <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
            {interaction.error}
          </Text>
        ) : null}

        <Text style={[styles.label, { color: theme.colors.ink }]}>Project</Text>
        <View style={styles.choiceRow}>
          <Choice
            label="Unassigned"
            active={currentTask.projectId === null}
            onPress={() => void setProject(null)}
          />
          {projects.map((item) => (
            <Choice
              key={item.id}
              label={item.title}
              active={currentTask.projectId === item.id}
              onPress={() => void setProject(ProjectIdSchema.make(item.id))}
            />
          ))}
        </View>
        {project ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Open project: ${project.title}`}
            onPress={() => navigation.openProject(project.id)}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text {...focus.label} style={{ color: theme.colors.pine, fontSize: theme.type.meta }}>
              Open project: {project.title}
              {project.archivedAt ? " (archived)" : ""}
            </Text>
          </Pressable>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cover options"
          accessibilityState={{ expanded: showCoverOptions }}
          onPress={() => setShowCoverOptions(!showCoverOptions)}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            marginTop: 16,
            minHeight: 48,
          }}
        >
          <TaskCover task={currentTask} project={project} size={36} />
          <Text style={{ flex: 1, color: theme.colors.ink, fontSize: theme.type.row }}>
            Cover options
          </Text>
          <Ionicons
            name={showCoverOptions ? "chevron-up" : "chevron-down"}
            size={18}
            color={theme.colors.muted}
          />
        </Pressable>
        {showCoverOptions ? (
          <>
            <Text style={{ color: theme.colors.muted, fontSize: theme.type.meta }}>
              Leave the URL blank to use a link or email in the task, the project image, or
              initials.
            </Text>
            <ImageUploadButton
              key={`image-${taskId}`}
              entityId={taskId}
              onUploaded={async (url) => {
                await updateTask({ taskId, imageUrl: url });
                setImageUrl(url);
              }}
            />
            <Text style={[styles.label, { color: theme.colors.ink }]}>Image URL</Text>
            <TextInput
              accessibilityLabel="Task image URL"
              value={imageUrl}
              onChangeText={setImageUrl}
              onBlur={() => void saveImageUrl()}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="https://…"
              placeholderTextColor={theme.colors.muted}
              style={inputStyle}
            />
          </>
        ) : null}

        {section !== "updates" ? <TaskUpdates taskId={task.id} /> : null}
        <Text style={[styles.label, { color: theme.colors.ink, marginTop: 28 }]}>History</Text>
        {history.length === 0 ? (
          <Text style={{ color: theme.colors.muted, fontSize: theme.type.meta }}>
            No history yet.
          </Text>
        ) : (
          history.map((event, index) => (
            <Row
              key={event.id}
              title={event.type}
              subtitle={[
                event.type === "task.updated" ? Object.keys(event.set).join(", ") : null,
                event.reason,
                event.at,
              ]
                .filter(Boolean)
                .join(" · ")}
              last={index === history.length - 1}
              style={{ marginHorizontal: -theme.space.screenX }}
            />
          ))
        )}
      </ScrollView>
    </Screen>
  );
}

function Choice(props: {
  readonly label: string;
  readonly active: boolean;
  readonly onPress: () => void;
  readonly disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={props.onPress}
      disabled={props.disabled}
      accessibilityRole="radio"
      accessibilityState={{ disabled: props.disabled, selected: props.active }}
      style={[
        styles.choice,
        {
          backgroundColor: props.active ? theme.colors.pineSoft : theme.colors.surface,
          borderColor: props.active ? theme.colors.pine : theme.colors.line,
          minHeight: 44,
        },
      ]}
    >
      <Text
        style={{
          color: props.active ? theme.colors.pine : theme.colors.ink,
          fontSize: theme.type.meta,
          fontWeight: "600",
          textTransform: "capitalize",
        }}
      >
        {props.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    minHeight: 60,
    borderBottomWidth: stroke.divider,
  },
  centered: { flex: 1, alignItems: "center", justifyContent: "center" },
  label: {
    fontSize: 13,
    fontWeight: "600",
    marginTop: 20,
    marginBottom: 8,
  },
  choiceRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  choice: {
    borderWidth: stroke.outline,
    borderRadius: radius.control,
    paddingHorizontal: 12,
    paddingVertical: 8,
    justifyContent: "center",
  },
  discuss: {
    alignSelf: "flex-start",
    borderRadius: radius.control,
    paddingHorizontal: 18,
    minHeight: 44,
    justifyContent: "center",
    paddingVertical: 10,
  },
});
