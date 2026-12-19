import { textField } from "../../ui/inputStyle";
import {
  localCalendarDate,
  selectTaskCatalog,
  type ProjectId,
  type Task,
  type TaskId,
  type TaskCatalogFilter,
} from "@yatma/core";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
} from "react-native";

import { useAppStore } from "../../state/atoms";
import { useTheme } from "../../theme/theme";
import { EmptyState, IconButton, Screen, ScreenHeader } from "../../ui";
import { useStackPlayer } from "../player/PlayerProvider";
import { useTaskNavigation } from "../task/useTaskNavigation";
import { TaskCatalogRow, TaskDraftRow } from "./TaskCatalogRow";
import { TitleDictation } from "../dictation/TitleDictation";
import { TaskToolbar } from "./TaskToolbar";
import { radius, stroke } from "../../ui/geometry";

/** Browse and assign tasks independently of project membership or today's commitments. */
export function TasksScreen(props: {
  readonly projectId?: ProjectId;
  readonly initialDue?: TaskCatalogFilter["due"];
}) {
  const store = useAppStore();
  const player = useStackPlayer();
  const theme = useTheme();
  const navigation = useTaskNavigation();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<TaskCatalogFilter["status"]>("open");
  const [sort, setSort] = useState<TaskCatalogFilter["sort"]>("priority");
  const [scheduled, setScheduled] = useState<NonNullable<TaskCatalogFilter["scheduled"]>>("all");
  const [due, setDue] = useState<TaskCatalogFilter["due"]>(props.initialDue ?? "all");
  const [projectId, setProjectId] = useState<ProjectId | null | undefined>(props.projectId);
  const [selected, setSelected] = useState<TaskId[] | null>(null);
  const list = useRef<FlatList<Task>>(null);
  const editor = useRef<ComponentRef<typeof TextInput>>(null);
  const [appended, setAppended] = useState<TaskId[]>([]);
  const [creating, setCreating] = useState(false);
  const { width } = useWindowDimensions();
  const [compact, setCompact] = useState(width < 540);
  const [draft, setDraft] = useState("");
  const [scheduleNotice, setScheduleNotice] = useState("");
  const [scheduling, setScheduling] = useState<TaskId | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!scheduleNotice) return;
    const timer = setTimeout(() => setScheduleNotice(""), 5000);
    return () => clearTimeout(timer);
  }, [scheduleNotice]);
  const folded = store.state.folded;
  const projects = [...folded.projects.values()];
  const tasks = selectTaskCatalog([...folded.tasks.values()], {
    query,
    status,
    sort,
    due,
    scheduled,
    projectId: props.projectId ?? projectId,
    today: localCalendarDate(new Date()),
  });
  // Keep newly entered rows in entry order until the user explicitly sorts again.
  if (appended.length) {
    const order = new Map(appended.map((id, index) => [id, index]));
    tasks.sort((a, b) => (order.get(a.id) ?? -1) - (order.get(b.id) ?? -1));
  }
  const selectedTasks = (selected ?? []).filter((id) => folded.tasks.has(id));
  const selectedProjects = new Set(selectedTasks.map((id) => folded.tasks.get(id)?.projectId));
  const selectedProject = selectedProjects.size === 1 ? [...selectedProjects][0] : undefined;
  async function assign(next: ProjectId | null) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await store.executeLocalCommands(
        selectedTasks.map((taskId) => ({
          type: "task.update" as const,
          input: { taskId, projectId: next },
        })),
      );
      setSelected(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not assign tasks.");
    } finally {
      setBusy(false);
    }
  }
  function cancelCreate() {
    setCreating(false);
    setDraft("");
  }
  function revealEditor() {
    list.current?.scrollToEnd({ animated: false });
  }
  async function create() {
    if (busy || !draft.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const id = await store.createTask({ title: draft.trim(), projectId: projectId ?? null });
      setAppended((ids) => [...ids, id]);
      setDraft((value) => (value === draft ? "" : value));
      editor.current?.focus();
      setQuery("");
      setStatus("open");
      setDue("all");
      setScheduled("all");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create task.");
    } finally {
      setBusy(false);
    }
  }
  async function schedule(taskId: TaskId, date: string | null) {
    if (scheduling) return;
    setScheduling(taskId);
    setScheduleNotice("");
    setError(null);
    try {
      await player.daily.scheduleTask(taskId, date, player.date, player.timezone);
      const title = folded.tasks.get(taskId)?.title;
      if (title && date === player.date) setScheduleNotice(`📅 Added to Today · ${title}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update scheduling.");
    } finally {
      setScheduling(null);
    }
  }
  function toggle(taskId: TaskId) {
    setSelected((ids) =>
      !ids ? null : ids.includes(taskId) ? ids.filter((id) => id !== taskId) : [...ids, taskId],
    );
  }
  return (
    <Screen>
      {!props.projectId ? <ScreenHeader tabTitle title="Tasks" /> : null}
      <TaskToolbar
        query={query}
        onQuery={setQuery}
        status={status}
        onStatus={(value) => {
          setStatus(value);
          setSelected(null);
        }}
        sort={sort}
        onSort={(value) => {
          setAppended([]);
          setSort(value);
        }}
        scheduled={scheduled}
        onScheduled={setScheduled}
        due={due}
        onDue={setDue}
        projectId={projectId}
        onProject={setProjectId}
        scoped={!!props.projectId}
        projects={projects}
        count={tasks.length}
        selecting={selected !== null}
        onSelect={() => setSelected([])}
        selected={selectedTasks.length}
        allSelected={tasks.length > 0 && tasks.every((task) => selectedTasks.includes(task.id))}
        onSelectAll={() => setSelected(tasks.map((task) => task.id))}
        onDeselectAll={() => setSelected([])}
        onClear={() => setSelected(null)}
        onAssign={(id) => void assign(id)}
        selectedProject={selectedProject}
        busy={busy}
      />
      {error ? (
        <Text accessibilityRole="alert" style={{ color: theme.colors.danger, padding: 16 }}>
          {error}
        </Text>
      ) : null}
      {scheduleNotice ? (
        <Text role="status" accessibilityLiveRegion="polite"
          style={{ color: theme.colors.pine, paddingHorizontal: 16, paddingVertical: 8 }}>
          {scheduleNotice}
        </Text>
      ) : null}
      <FlatList
        ref={list}
        onLayout={(event) => setCompact(event.nativeEvent.layout.width < 540)}
        onContentSizeChange={creating ? revealEditor : undefined}
        data={tasks}
        keyExtractor={(task) => task.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        renderItem={({ item: task }) => (
          <TaskCatalogRow
            compact={compact}
            task={task}
            selecting={selected !== null}
            selected={selectedTasks.includes(task.id)}
            busy={busy}
            todayDate={player.date}
            scheduling={scheduling !== null}
            onToggleSelect={() => toggle(task.id)}
            onOpen={() => navigation.openTask(task.id)}
            onSchedule={(date) => void schedule(task.id, date)}
          />
        )}
        ListEmptyComponent={<EmptyState message="No tasks match this view." />}
        ListFooterComponent={
          selected !== null ? undefined : creating ? (
            <TaskDraftRow compact={compact}>
              <TextInput
                ref={editor}
                autoFocus
                submitBehavior="submit"
                blurOnSubmit={false}
                onFocus={revealEditor}
                accessibilityLabel="New task title"
                value={draft}
                onChangeText={setDraft}
                placeholder="Task name"
                placeholderTextColor={theme.colors.muted}
                style={{
                  ...(compact ? { width: "100%" as const } : { flex: 1 }),
                  ...textField(theme.colors),
                  fontSize: theme.type.row,
                  fontWeight: "500",
                }}
                onSubmitEditing={() => void create()}
                onKeyPress={(event) => {
                  if (event.nativeEvent.key === "Escape") cancelCreate();
                }}
              />
              <TitleDictation value={draft} onChangeText={setDraft} disabled={busy} />
              <IconButton
                name="checkmark-outline"
                accessibilityLabel="Create task"
                disabled={busy || !draft.trim()}
                onPress={() => void create()}
              />
              <IconButton
                name="close-outline"
                accessibilityLabel="Cancel new task"
                disabled={busy}
                onPress={cancelCreate}
              />
            </TaskDraftRow>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add task"
              onPress={() => setCreating(true)}
              style={[styles.addTask, { borderColor: theme.colors.line }]}
            >
              <Text style={{ color: theme.colors.muted, fontSize: 14 }}>+ task</Text>
            </Pressable>
          )
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingBottom: 40, width: "100%", alignSelf: "center" },
  addTask: {
    marginTop: 8,
    borderStyle: "dashed",
    borderWidth: stroke.outline,
    borderRadius: radius.card,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 12,
  },
});
