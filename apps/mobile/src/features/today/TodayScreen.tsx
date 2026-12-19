import { Ionicons } from "@expo/vector-icons";
import {
  addCalendarDays,
  deriveEntryTime,
  generateShortId,
  selectDayEntries,
  TaskId,
  type DayEntry,
  type WorkInterval,
} from "@yatma/core";
import { useEffect, useState } from "react";
import { randomUUID } from "expo-crypto";
import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { DragEndParams, RenderItemParams } from "react-native-draggable-flatlist";

import { useTodayReview } from "../home/useTodayReview";
import { useStackPlayer } from "../player/PlayerProvider";
import { requestPlanToday } from "../chat/planIntent";
import { Action } from "./TodayControls";
import { planSummary } from "./planSummary";
import { dayMoveFromDrop } from "./reorder";
import { TodayList } from "./TodayList";
import { TodayEntryRow } from "./TodayEntryRow";
import { TodaySchedulePicker } from "./TodaySchedulePicker";
import { useTheme } from "../../theme/theme";
import { availableTemplates } from "../routines/availableTemplates";
import { DueExpectations } from "../contacts/ContactsScreen";
import { GmailControls } from "../gmail/GmailControls";
import { Screen, ScreenHeader } from "../../ui";
import { TitleDictation } from "../dictation/TitleDictation";
import { formatDuration } from "../player/time";
import { radius, stroke } from "../../ui/geometry";

function MainAction(props: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  accessibilityLabel?: string;
  primary: boolean;
  disabled?: boolean;
  expanded?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const color = props.primary ? colors.onPine : colors.pine;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel ?? props.label}
      accessibilityState={{ disabled: props.disabled, expanded: props.expanded }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.mainAction,
        {
          backgroundColor: props.primary ? colors.pine : colors.pineSoft,
          opacity: props.disabled ? 0.5 : pressed ? 0.8 : 1,
        },
      ]}
    >
      <Ionicons name={props.icon} color={color} size={20} />
      <Text style={{ color, fontSize: 16, fontWeight: "600", flexShrink: 1 }}>{props.label}</Text>
    </Pressable>
  );
}

/** Today's independently ordered plan, routine assembly, editable allocations and actual history. */
export function TodayScreen() {
  const player = useStackPlayer();
  const router = useRouter();
  const review = useTodayReview();
  const { drag: reviewDrag } = review;
  const theme = useTheme();
  const { state, date, timezone, dayId, daily, runtime, runtimeState, entries } = player;
  const [focusedEntryId, setFocusedEntryId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [choosingTasks, setChoosingTasks] = useState(false);
  const { pick } = useLocalSearchParams<{ pick?: string }>();
  const [addingTask, setAddingTask] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");
  const [addingActivity, setAddingActivity] = useState(false);
  const [activityTitle, setActivityTitle] = useState("");
  const [activityMinutes, setActivityMinutes] = useState("15");
  const intervals = [...state.folded.workIntervals.values()];
  const current = player.selected;
  const currentTitle = current?.taskId
    ? (state.folded.tasks.get(current.taskId)?.title ?? current.title)
    : current?.title;
  const history = selectDayEntries(state.folded.dayEntries, dayId, true).filter(
    (entry) => entry.status !== "pending",
  );
  const tomorrowDate = addCalendarDays(date, 1);
  const tomorrowEntries = [...state.folded.days.values()]
    .filter((day) => day.date === tomorrowDate)
    .flatMap((day) => selectDayEntries(state.folded.dayEntries, day.id));

  useEffect(() => {
    if (!state.ready) return;
    let current = true;
    void daily.ensureToday(date, timezone, true).catch((cause: unknown) => {
      if (current)
        setError(cause instanceof Error ? cause.message : "Could not prepare today. Try Reload.");
    });
    return () => {
      current = false;
    };
  }, [state.ready, state.accountId, date, timezone, daily]);

  useEffect(() => {
    if (pick !== "1") return;
    setChoosingTasks(true);
    reviewDrag.scroll.current?.scrollToOffset({ offset: 0, animated: false });
    router.setParams({ pick: undefined });
  }, [pick, reviewDrag.scroll, router]);

  // The opening routine can insert rows above a task. Keep the heading focused while it loads.
  const assembling = !state.folded.days.get(dayId)?.assembled && !error;

  async function refresh() {
    setError(null);
    try {
      await daily.ensureToday(date, timezone, true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not refresh today.");
    }
  }
  async function addTask() {
    const title = taskTitle.trim();
    if (!title || assembling || runtimeState.pending) return;
    const saved = await runtime.execute([
      {
        type: "task.create",
        taskId: TaskId.make(generateShortId("t_")),
        input: { title, scheduledDate: date },
      },
    ]);
    if (saved) {
      setTaskTitle("");
      setAddingTask(false);
      setChoosingTasks(false);
    }
  }
  async function startFocus() {
    if (!current) return;
    if (player.active || (await runtime.play(current.id))) router.push("/focus");
  }
  async function addActivity(kind: "activity" | "break") {
    const title = kind === "break" ? "Break" : activityTitle.trim();
    const minutes = kind === "break" ? player.preferences.breakMinutes : Number(activityMinutes);
    if (!title) {
      setError("Give the activity a title.");
      return;
    }
    if (!(minutes > 0 && minutes <= 1440)) {
      setError("Choose between 1 and 1440 minutes.");
      return;
    }
    const saved = await runtime.execute([
      {
        type: "day.add",
        dayId,
        kind,
        title,
        allocationMinutes: minutes,
        entryId: randomUUID(),
      },
    ]);
    if (saved && kind === "activity") {
      setActivityTitle("");
      setAddingActivity(false);
    }
  }
  function moveEntry(entry: DayEntry, direction: "up" | "down") {
    const index = entries.findIndex((item) => item.id === entry.id);
    const before = direction === "up" ? entries[index - 1]?.id : (entries[index + 2]?.id ?? null);
    if (before === undefined) return;
    void runtime.execute([{ type: "day.move", entryId: entry.id, beforeEntryId: before }]);
  }
  function reorder({ data, from, to }: DragEndParams<DayEntry>) {
    if (runtimeState.pending) return;
    const command = dayMoveFromDrop(data, from, to);
    if (command) void runtime.execute([command]);
  }
  function renderEntry({ item, drag, isActive }: RenderItemParams<DayEntry>) {
    const index = entries.findIndex((entry) => entry.id === item.id);
    const task = item.taskId ? state.folded.tasks.get(item.taskId) : undefined;
    if (task && review.reviewing) {
      return (
        <View style={[styles.column, { paddingHorizontal: theme.space.screenX }]}>
          {review.plannedRow(task)}
        </View>
      );
    }
    return (
      <View
        {...(task ? reviewDrag.layout(task.id) : {})}
        style={[styles.column, { paddingHorizontal: theme.space.screenX }]}
      >
        <TodayEntryRow
          entry={item}
          planButton={task ? review.planButton(task) : null}
          hasUpdates={!!task && review.updates.has(task.id)}
          focused={focusedEntryId === item.id}
          onFocusRow={() => setFocusedEntryId(focusedEntryId === item.id ? null : item.id)}
          onSwipe={() => setFocusedEntryId(null)}
          drag={drag}
          dragging={isActive}
          moveUp={index > 0 ? () => moveEntry(item, "up") : undefined}
          moveDown={index < entries.length - 1 ? () => moveEntry(item, "down") : undefined}
        />
      </View>
    );
  }
  return (
    <Screen>
      <View style={styles.column}>
        <ScreenHeader tabTitle title="Today" />
      </View>
      <View ref={reviewDrag.viewport} collapsable={false} style={{ flex: 1 }}>
        <TodayList
          listRef={reviewDrag.scroll}
          onContentSizeChange={(_, height) => {
            reviewDrag.contentHeight.current = height;
          }}
          onOffsetChange={(offset) => {
            reviewDrag.offset.current = offset;
          }}
          scrollEventThrottle={16}
          data={assembling ? [] : [...entries]}
          keyExtractor={(entry) => entry.id}
          renderItem={renderEntry}
          onDragEnd={reorder}
          disabled={runtimeState.pending}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 28 }}
          ListHeaderComponent={
            <View style={[styles.column, { paddingHorizontal: theme.space.screenX }]}>
              {error ? (
                <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
                  {error}
                </Text>
              ) : null}
              {runtimeState.error ? (
                <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
                  {runtimeState.error}
                </Text>
              ) : null}
              {player.overlaps.length ? (
                <Text
                  accessibilityRole="alert"
                  style={{ color: theme.colors.danger, marginVertical: 8 }}
                >
                  Overlapping runs were recorded on different devices. Review the intervals below;
                  their overlap is not silently added twice.
                </Text>
              ) : null}
              {player.clockWarning ? (
                <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
                  {player.clockWarning}
                </Text>
              ) : null}
              <View style={styles.mainActions}>
                <MainAction
                  icon="add-outline"
                  label="Add task"
                  primary={!current}
                  expanded={addingTask}
                  disabled={assembling || runtimeState.pending}
                  onPress={() => setAddingTask(!addingTask)}
                />
                {current && !assembling ? (
                  <MainAction
                    icon={player.active ? "expand-outline" : "play"}
                    label={player.active ? "Return to Focus" : "Start in Focus"}
                    accessibilityLabel={
                      player.active
                        ? `Return to Focus: ${currentTitle}`
                        : `Start in Focus: ${currentTitle}`
                    }
                    primary
                    disabled={runtimeState.pending}
                    onPress={() => void startFocus()}
                  />
                ) : null}
              </View>
              {addingTask ? (
                <View style={styles.actions}>
                  <TextInput
                    autoFocus
                    accessibilityLabel="New task title"
                    placeholder="What needs doing?"
                    placeholderTextColor={theme.colors.muted}
                    style={[
                      styles.input,
                      {
                        flexGrow: 1,
                        flexBasis: 180,
                        color: theme.colors.ink,
                        borderColor: theme.colors.inputBorder,
                      },
                    ]}
                    value={taskTitle}
                    editable={!runtimeState.pending}
                    onChangeText={setTaskTitle}
                    returnKeyType="done"
                    onSubmitEditing={() => void addTask()}
                  />
                  <TitleDictation
                    value={taskTitle}
                    onChangeText={setTaskTitle}
                    disabled={runtimeState.pending}
                  />
                  <Action
                    label="Add to Today"
                    disabled={!taskTitle.trim() || runtimeState.pending || assembling}
                    onPress={() => void addTask()}
                  />
                </View>
              ) : null}
              <View style={styles.actions}>
                <Action
                  label="Pick tasks"
                  accessibilityLabel="Choose tasks"
                  expanded={choosingTasks}
                  selected={choosingTasks}
                  onPress={() => setChoosingTasks(!choosingTasks)}
                />
                <Action
                  label={review.reviewing ? "Reviewing" : "Review plan"}
                  accessibilityLabel={
                    review.reviewing
                      ? "Review in progress"
                      : review.reviewDue
                        ? "Review today's tasks"
                        : "Review plan"
                  }
                  selected={review.reviewing || review.reviewDue}
                  disabled={review.reviewing || !review.reviewReady}
                  onPress={review.startReview}
                />
                <Action
                  label="Plan today"
                  onPress={() => {
                    requestPlanToday();
                    router.navigate("/chat");
                  }}
                />
              </View>
              <DueExpectations today={date} />
              <GmailControls morning />
              {choosingTasks ? <TodaySchedulePicker /> : null}
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginTop: 8,
                }}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.heading, { color: theme.colors.ink }]}>
                    Your stack · {assembling ? "…" : entries.length}
                  </Text>
                  {!assembling ? (
                    <Text style={{ color: theme.colors.muted }}>{planSummary(entries)}</Text>
                  ) : null}
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={showOptions ? "Fewer options" : "More options"}
                  accessibilityState={{ expanded: showOptions }}
                  onPress={() => setShowOptions(!showOptions)}
                  style={styles.button}
                >
                  <Ionicons
                    name={showOptions ? "chevron-up" : "ellipsis-horizontal"}
                    size={20}
                    color={theme.colors.muted}
                  />
                </Pressable>
              </View>
              {showOptions ? (
                <View style={styles.actions}>
                  <Action
                    label="Templates"
                    expanded={showTemplates}
                    selected={showTemplates}
                    onPress={() => setShowTemplates(!showTemplates)}
                  />
                  <Action
                    label="Insert break"
                    onPress={() => void addActivity("break")}
                    disabled={assembling || runtimeState.pending}
                  />
                  <Link
                    href="/focus"
                    accessibilityLabel="Open focus mode"
                    style={{ color: theme.colors.pine, padding: 14, fontWeight: "600" }}
                  >
                    Focus
                  </Link>
                  <Action
                    label="Reload today's plan"
                    onPress={() => void refresh()}
                    disabled={runtimeState.pending}
                  />
                  <Text style={{ color: theme.colors.muted, marginBottom: 8 }}>
                    Drag the handle to reorder, or focus it and use the arrow keys. Times use{" "}
                    {timezone}.
                  </Text>
                </View>
              ) : null}
              {showOptions && showTemplates ? (
                <View style={styles.section}>
                  <Text style={[styles.heading, { color: theme.colors.ink }]}>
                    Add a template to Today
                  </Text>
                  <Text style={{ color: theme.colors.muted }}>
                    Only missing items are added. Your opening routine stays the same.
                  </Text>
                  <View style={styles.actions}>
                    {availableTemplates(state.folded.stackTemplates.values()).map((template) => (
                      <Action
                        key={template.id}
                        label={`Add ${template.title}`}
                        disabled={assembling || runtimeState.pending}
                        onPress={async () => {
                          const added = await runtime.execute([
                            {
                              type: "day.assemble",
                              dayId,
                              templateId: template.id,
                              includeBacklog: false,
                              append: true,
                            },
                          ]);
                          if (added) setShowTemplates(false);
                        }}
                      />
                    ))}
                    <Action label="Manage routines" onPress={() => router.push("/routines")} />
                  </View>
                </View>
              ) : null}
              {review.header}
            </View>
          }
          ListFooterComponent={
            assembling ? (
              <ActivityIndicator
                accessibilityLabel="Preparing today's stack"
                color={theme.colors.pine}
              />
            ) : (
              <View style={[styles.column, { paddingHorizontal: theme.space.screenX }]}>
                {review.footer}
                {tomorrowEntries.length ? (
                  <TomorrowPreview
                    key={tomorrowDate}
                    date={tomorrowDate}
                    entries={tomorrowEntries}
                  />
                ) : null}
                <Action
                  label={addingActivity ? "Cancel activity" : "Add an activity"}
                  expanded={addingActivity}
                  onPress={() => setAddingActivity(!addingActivity)}
                />
                {addingActivity ? (
                  <View style={styles.section}>
                    <TextInput
                      accessibilityLabel="Activity title"
                      value={activityTitle}
                      onChangeText={setActivityTitle}
                      placeholder="Activity title"
                      placeholderTextColor={theme.colors.muted}
                      style={[
                        styles.input,
                        { color: theme.colors.ink, borderColor: theme.colors.inputBorder },
                      ]}
                    />
                    <Text style={{ color: theme.colors.muted }}>Duration (min)</Text>
                    <TextInput
                      accessibilityLabel="Activity duration in minutes"
                      value={activityMinutes}
                      onChangeText={setActivityMinutes}
                      keyboardType="decimal-pad"
                      style={[
                        styles.input,
                        { color: theme.colors.ink, borderColor: theme.colors.inputBorder },
                      ]}
                    />
                    <Action
                      label="Add activity"
                      onPress={() => void addActivity("activity")}
                      disabled={runtimeState.pending}
                    />
                  </View>
                ) : null}
                <Action
                  label={showHistory ? "Hide time & day history" : "Time & day history"}
                  onPress={() => setShowHistory(!showHistory)}
                />
                {showHistory ? (
                  <View style={styles.section}>
                    {history.map((entry) => (
                      <View key={entry.id} style={{ paddingVertical: 8 }}>
                        <Text style={{ color: theme.colors.ink }}>
                          {entry.taskId
                            ? (state.folded.tasks.get(entry.taskId)?.title ?? entry.title)
                            : entry.title}{" "}
                          · {entry.status}
                        </Text>
                        <Text style={{ color: theme.colors.muted }}>
                          {deriveEntryTime(entry, intervals, player.now).actualSeconds >= 1
                            ? `${formatDuration(deriveEntryTime(entry, intervals, player.now).actualSeconds)} worked · `
                            : ""}
                          {entry.allocationMinutes} min planned
                        </Text>
                        {entry.taskId ? (
                          <Link href={`/task/${entry.taskId}`} style={{ color: theme.colors.pine }}>
                            Open task
                          </Link>
                        ) : null}
                      </View>
                    ))}
                    {intervals
                      .filter((interval) => interval.dayId === dayId)
                      .map((interval) => (
                        <IntervalRow key={interval.id} interval={interval} />
                      ))}
                    {!history.length && !intervals.some((interval) => interval.dayId === dayId) ? (
                      <Text style={{ color: theme.colors.muted }}>
                        No time or completed entries yet.
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </View>
            )
          }
        />
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <View
            ref={reviewDrag.board}
            collapsable={false}
            style={[styles.column, { flex: 1, width: "100%" }]}
          >
            {reviewDrag.overlay}
          </View>
        </View>
      </View>
      {review.dialog}
    </Screen>
  );
}

/** Read-only committed destination for Tomorrow transfers, including carried work order. */
function TomorrowPreview(props: { readonly date: string; readonly entries: readonly DayEntry[] }) {
  const player = useStackPlayer();
  const theme = useTheme();
  const [showAll, setShowAll] = useState(false);
  const preparation = props.entries.filter((entry) => entry.preparation);
  const work = props.entries.filter((entry) => !entry.preparation);
  const carried = work.filter((entry) => entry.carryOrder !== null);
  const visibleWork = showAll ? work : work.slice(0, 5);
  function title(entry: DayEntry) {
    return entry.taskId
      ? (player.state.folded.tasks.get(entry.taskId)?.title ?? entry.title)
      : entry.title;
  }
  return (
    <View
      style={[
        styles.section,
        { borderBottomWidth: stroke.divider, borderColor: theme.colors.line },
      ]}
    >
      <Text
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
        style={[styles.heading, { color: theme.colors.ink }]}
      >
        Tomorrow commitments · {props.date}
      </Text>
      {preparation.length ? (
        <View style={{ gap: 4 }}>
          <Text style={{ color: theme.colors.muted, fontSize: theme.type.meta }}>
            Preparation before work
          </Text>
          {preparation.map((entry) => (
            <Text key={entry.id} style={{ color: theme.colors.muted }}>
              {title(entry)} · {entry.allocationMinutes} min
            </Text>
          ))}
        </View>
      ) : null}
      {visibleWork.map((entry, index) => (
        <View key={entry.id} style={styles.backlogRow}>
          <Text style={{ color: theme.colors.muted, width: 22 }}>{index + 1}.</Text>
          <View style={{ flex: 1, gap: 3 }}>
            {entry.taskId ? (
              <Link
                href={`/task/${entry.taskId}`}
                style={{ color: theme.colors.pine, fontWeight: "600", paddingVertical: 4 }}
              >
                {title(entry)}
              </Link>
            ) : (
              <Text style={{ color: theme.colors.ink }}>{title(entry)}</Text>
            )}
            <Text style={{ color: theme.colors.muted, fontSize: theme.type.meta }}>
              {formatDuration(entry.allocationMinutes * 60)} planned
              {entry.carryOrder !== null
                ? ` · Carried commitment ${carried.findIndex((item) => item.id === entry.id) + 1}`
                : entry.kind === "break"
                  ? " · Break"
                  : " · Planned work"}
            </Text>
          </View>
        </View>
      ))}
      {work.length > 5 ? (
        <Action
          label={
            showAll ? "Show fewer tomorrow entries" : `Show all ${work.length} tomorrow entries`
          }
          onPress={() => setShowAll(!showAll)}
        />
      ) : null}
    </View>
  );
}

function IntervalRow(props: { readonly interval: WorkInterval }) {
  const player = useStackPlayer();
  const theme = useTheme();
  const interval = props.interval;
  const entry = player.state.folded.dayEntries.get(interval.entryId);
  const seconds =
    interval.correctedSeconds ??
    Math.max(
      0,
      (Date.parse(interval.endedAt ?? player.now) - Date.parse(interval.startedAt)) / 1000,
    );
  const [correction, setCorrection] = useState("");
  const amount = Number(correction);
  return (
    <View
      style={{
        gap: 6,
        paddingVertical: 12,
        borderTopWidth: stroke.divider,
        borderColor: theme.colors.line,
      }}
    >
      <Text style={{ color: theme.colors.ink }}>
        {entry?.title ?? "Recorded interval"} · {formatDuration(seconds)}
      </Text>
      <Text style={{ color: theme.colors.muted, fontSize: theme.type.meta }}>
        {new Date(interval.startedAt).toLocaleTimeString()} →{" "}
        {interval.endedAt ? new Date(interval.endedAt).toLocaleTimeString() : "still running"} ·{" "}
        {interval.deviceId}
      </Text>
      {interval.endedAt ? (
        <View style={styles.actions}>
          <TextInput
            accessibilityLabel={`Correct actual minutes for ${entry?.title ?? "interval"}`}
            value={correction}
            onChangeText={setCorrection}
            placeholder="Correct actual minutes"
            placeholderTextColor={theme.colors.muted}
            keyboardType="decimal-pad"
            style={[
              styles.input,
              { color: theme.colors.ink, borderColor: theme.colors.inputBorder, flex: 1 },
            ]}
          />
          <Action
            label="Save correction"
            disabled={
              !correction.trim() ||
              !Number.isFinite(amount) ||
              amount < 0 ||
              player.runtimeState.pending
            }
            onPress={() => {
              void player.runtime.execute([
                { type: "player.correct", intervalId: interval.id, seconds: amount * 60 },
              ]);
            }}
          />
        </View>
      ) : (
        <Action
          label="Pause to correct time"
          onPress={() => {
            void player.runtime.pause(interval.entryId);
          }}
        />
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  column: { width: "100%", maxWidth: 816, alignSelf: "center" },
  mainActions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  mainAction: {
    flexDirection: "row",
    flexGrow: 1,
    flexBasis: 140,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: radius.control,
  },
  heading: { fontSize: 19, fontWeight: "600", marginTop: 8, marginBottom: 4 },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4, marginTop: 8 },
  button: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 12,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: radius.control,
  },
  section: { gap: 8, paddingVertical: 12 },
  backlogRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  input: {
    minHeight: 44,
    borderWidth: stroke.outline,
    borderRadius: radius.control,
    paddingHorizontal: 12,
    fontSize: 15,
    backgroundColor: "transparent",
  },
});
