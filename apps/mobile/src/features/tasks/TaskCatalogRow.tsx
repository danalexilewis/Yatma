import { addCalendarDays, scheduledDateForPreset, type Task } from "@yatma/core";
import type { ReactNode } from "react";
import { SelectionMark } from "./SelectionMark";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { focus } from "../../ui/focus";
import { TaskLinkButton, TaskLinkSkeleton } from "../task/TaskLinkButton";
import { TaskMetadata } from "../task/TaskMetadata";
import { TaskStatusCircle, TaskStatusSkeleton } from "../task/TaskStatusCircle";
import { useTheme } from "../../theme/theme";
import { ActionRow } from "../../ui/ActionRow";
import { stroke } from "../../ui/geometry";

/** Catalog rows keep bulk select and completion as independent controls. */
export function TaskCatalogRow(props: {
  readonly task: Task;
  readonly selected: boolean;
  readonly busy: boolean;
  readonly todayDate: string;
  readonly scheduling: boolean;
  readonly onToggleSelect: () => void;
  readonly onOpen: () => void;
  readonly onSchedule: (date: string | null) => void;
}) {
  const theme = useTheme();
  const task = props.task;
  const done = task.status === "done" || task.status === "cancelled";
  const line = taskStatusLine(task);
  const scheduledToday = task.scheduledDate === props.todayDate && !task.deletedAt && !done;
  const content = (
    <View style={styles.row}>
      <Pressable
        disabled={props.busy}
        accessibilityRole="checkbox"
        aria-checked={props.selected}
        accessibilityLabel={`Select ${task.title}`}
        accessibilityState={{ checked: props.selected }}
        onPress={props.onToggleSelect}
        style={styles.check}
      >
        <SelectionMark checked={props.selected} />
      </Pressable>
      <View style={[styles.divider, { backgroundColor: theme.colors.line }]} />
      <TaskStatusCircle taskId={task.id} fallbackLabel={task.title} />
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`Open task: ${task.title}`}
        onPress={props.onOpen}
        style={{ flex: 1, paddingVertical: 10 }}
      >
        <Text
          {...focus.label}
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
    </View>
  );
  return (
    <View style={{ borderBottomColor: theme.colors.line, borderBottomWidth: stroke.divider }}>
      {done || task.deletedAt ? (
        <View style={styles.row}>
          <View style={{ flex: 1 }}>{content}</View>
          <TaskLinkButton task={task} />
        </View>
      ) : (
        <ActionRow
          title={task.title}
          trailing={<TaskLinkButton task={task} />}
          disabled={props.scheduling}
          swipeRight={[
            {
              label: scheduledToday ? "Off today" : "Today",
              icon: scheduledToday ? "remove-circle-outline" : "today-outline",
              accessibilityLabel: scheduledToday
                ? `Unschedule ${task.title} from Today`
                : `Schedule ${task.title} for today`,
              disabled: props.scheduling,
              onPress: () => props.onSchedule(scheduledToday ? null : props.todayDate),
            },
          ]}
          swipeLeft={[
            {
              label: "Tomorrow",
              icon: "calendar-outline",
              accessibilityLabel: `Schedule ${task.title} for tomorrow`,
              disabled: props.scheduling,
              onPress: () => props.onSchedule(addCalendarDays(props.todayDate, 1)),
            },
            {
              label: "Next week",
              icon: "calendar-number-outline",
              accessibilityLabel: `Schedule ${task.title} for next week`,
              disabled: props.scheduling,
              onPress: () => props.onSchedule(scheduledDateForPreset(props.todayDate, "next_week")),
            },
          ]}
        >
          {content}
        </ActionRow>
      )}
    </View>
  );
}

/** Keep the editor in the same title column as the saved rows. */
export function TaskDraftRow({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <View
      style={[styles.row, { borderColor: theme.colors.line, borderBottomWidth: stroke.divider }]}
    >
      <View style={[styles.check, { opacity: 0.65 }]}>
        <SelectionMark checked={false} />
      </View>
      <View style={[styles.divider, { backgroundColor: theme.colors.line }]} />
      <TaskStatusSkeleton />
      {children}
      <TaskLinkSkeleton />
    </View>
  );
}

const styles = StyleSheet.create({
  divider: { width: 1, height: 24 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingRight: 8,
  },
  check: { width: 32, minHeight: 44, alignItems: "center", justifyContent: "center" },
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
