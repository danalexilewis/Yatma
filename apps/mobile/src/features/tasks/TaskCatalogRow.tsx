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
import { radius, stroke } from "../../ui/geometry";

/** Catalog rows keep bulk select and completion as independent controls. */
export function TaskCatalogRow(props: {
  readonly compact: boolean;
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
  const link = <TaskLinkButton task={task} quiet={props.compact} />;
  const select = (
    <Pressable
      disabled={props.busy}
      accessibilityRole="checkbox"
      aria-checked={props.selected}
      accessibilityLabel={`Select ${task.title}`}
      accessibilityState={{ checked: props.selected }}
      onPress={props.onToggleSelect}
      style={props.compact ? styles.cardSelect : styles.check}
    >
      <SelectionMark checked={props.selected} />
    </Pressable>
  );
  const footer = (
    <View style={styles.cardLine}>
      {select}
      {link}
    </View>
  );
  const content = (
    <View style={props.compact ? [styles.cardLine, styles.cardMain] : styles.row}>
      {!props.compact && select}
      {!props.compact && <View style={[styles.divider, { backgroundColor: theme.colors.line }]} />}
      <TaskStatusCircle taskId={task.id} fallbackLabel={task.title} />
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`Open task: ${task.title}`}
        onPress={props.onOpen}
        style={props.compact ? styles.cardTitle : { flex: 1, paddingVertical: 10 }}
      >
        <Text
          {...focus.label}
          style={{
            color: done || task.deletedAt ? theme.colors.muted : theme.colors.ink,
            fontSize: theme.type.row,
            fontWeight: props.compact ? "600" : "500",
            lineHeight: props.compact ? 21 : undefined,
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
    <View
      style={
        props.compact
          ? {
              borderRadius: radius.control,
              overflow: "hidden",
              borderColor: theme.colors.line,
              backgroundColor: theme.colors.surface,
              borderWidth: stroke.outline,
              paddingHorizontal: 4,
              marginBottom: 8,
            }
          : { borderBottomColor: theme.colors.line, borderBottomWidth: stroke.divider }
      }
    >
      {done || task.deletedAt ? (
        <View style={props.compact ? undefined : styles.row}>
          <View style={props.compact ? undefined : { flex: 1 }}>{content}</View>
          {props.compact ? footer : link}
        </View>
      ) : (
        <ActionRow
          title={task.title}
          surface={props.compact ? theme.colors.surface : undefined}
          trailing={props.compact ? undefined : link}
          footer={props.compact ? footer : undefined}
          footerGap={props.compact ? 0 : undefined}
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

/** Keep the input mounted when the actions wrap below it. */
export function TaskDraftRow({ children, compact }: { children: ReactNode; compact: boolean }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.row,
        compact && { flexWrap: "wrap", justifyContent: "flex-end", paddingRight: 0 },
        { borderColor: theme.colors.line, borderBottomWidth: stroke.divider },
      ]}
    >
      {!compact && (
        <>
          <View style={[styles.check, { opacity: 0.65 }]}>
            <SelectionMark checked={false} />
          </View>
          <View style={[styles.divider, { backgroundColor: theme.colors.line }]} />
          <TaskStatusSkeleton />
        </>
      )}
      {children}
      {!compact && <TaskLinkSkeleton />}
    </View>
  );
}

const styles = StyleSheet.create({
  cardLine: { flexDirection: "row", gap: 4 },
  cardMain: { alignItems: "flex-start", paddingTop: 4, paddingRight: 12 },
  cardTitle: { flex: 1, minWidth: 0, minHeight: 48, paddingTop: 8 },
  cardSelect: { width: 44, minHeight: 48, alignItems: "center", justifyContent: "center" },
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
