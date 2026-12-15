import type { Task } from "@yatma/core";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { TaskCover } from "../task/TaskCover";
import { TaskMetadata } from "../task/TaskMetadata";
import { TaskStatusCircle } from "../task/TaskStatusCircle";
import { useFoldedState } from "../../state/atoms";
import { useTheme } from "../../theme/theme";
import { IconButton } from "../../ui";
import { radius, stroke } from "../../ui/geometry";

/** Catalog rows keep bulk select and completion as independent controls. */
export function TaskCatalogRow(props: {
  readonly task: Task;
  readonly selected: boolean;
  readonly busy: boolean;
  readonly todayDate: string;
  readonly scheduling: boolean;
  readonly onToggleSelect: () => void;
  readonly onOpen: () => void;
  readonly onToggleToday: () => void;
}) {
  const theme = useTheme();
  const folded = useFoldedState();
  const task = props.task;
  const project = task.projectId ? folded.projects.get(task.projectId) : undefined;
  const done = task.status === "done";
  const line = taskStatusLine(task);
  const scheduledToday = task.scheduledDate === props.todayDate && !task.deletedAt && !done;
  return (
    <View style={[styles.row, { borderColor: theme.colors.line }]}>
      <Pressable
        disabled={props.busy}
        accessibilityRole="checkbox"
        aria-checked={props.selected}
        accessibilityLabel={`Select ${task.title}`}
        accessibilityState={{ checked: props.selected }}
        onPress={props.onToggleSelect}
        style={styles.check}
      >
        <View
          style={[
            styles.mark,
            {
              borderColor: props.selected ? theme.colors.pine : theme.colors.line,
              backgroundColor: props.selected ? theme.colors.pine : "transparent",
            },
          ]}
        >
          {props.selected ? (
            <Ionicons name="checkmark" size={12} color={theme.colors.onPine} />
          ) : null}
        </View>
      </Pressable>
      <TaskStatusCircle taskId={task.id} fallbackLabel={task.title} />
      <TaskCover task={task} project={project} size={36} />
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`Open task: ${task.title}`}
        onPress={props.onOpen}
        style={{ flex: 1, paddingVertical: 10 }}
      >
        <Text
          style={{
            color: done || task.deletedAt ? theme.colors.muted : theme.colors.ink,
            fontSize: theme.type.row,
            fontWeight: "500",
            textDecorationLine: done ? "line-through" : "none",
          }}
        >
          {task.title}
        </Text>
        <TaskMetadata task={task} />
        {line ? (
          <Text
            style={{
              color: scheduledToday ? theme.colors.pine : theme.colors.muted,
              fontSize: theme.type.meta,
              marginTop: 2,
            }}
          >
            {line}
          </Text>
        ) : null}
      </Pressable>
      {!task.deletedAt && task.status !== "done" ? (
        <IconButton
          name="today-outline"
          tooltip={
            task.scheduledDate === props.todayDate ? "Unschedule from Today" : "Schedule for today"
          }
          accessibilityLabel={
            task.scheduledDate === props.todayDate
              ? `Unschedule ${task.title} from Today`
              : `Schedule ${task.title} for today`
          }
          color={task.scheduledDate === props.todayDate ? theme.colors.pine : undefined}
          disabled={props.scheduling}
          onPress={props.onToggleToday}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderBottomWidth: stroke.divider,
    paddingHorizontal: 8,
  },
  check: { width: 36, minHeight: 44, alignItems: "center", justifyContent: "center" },
  mark: {
    width: 18,
    height: 18,
    borderRadius: radius.round,
    borderWidth: stroke.indicator,
    alignItems: "center",
    justifyContent: "center",
  },
});

function taskStatusLine(task: Task): string | null {
  const parts = [
    task.deletedAt ? "Deleted" : task.status === "done" ? "Completed" : null,
    task.priority ? `${task.priority[0]!.toUpperCase()}${task.priority.slice(1)} priority` : null,
    task.scheduledDate ? `Scheduled ${task.scheduledDate}` : null,
    task.dueDate ? `Due ${task.dueDate}` : null,
  ].filter((part): part is string => part !== null);
  if (!parts.length) return null;
  return parts.join(" · ");
}
