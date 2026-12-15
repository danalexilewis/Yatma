import { useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import type { Task } from "@yatma/core";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import type { TaskReviewScope, ReviewReceiptSnapshot } from "./taskReview";
import { parseReviewReceipt } from "./taskReview";
import { ActivityHeading } from "./ActivityHeading";
import { useTheme } from "../../theme/theme";
import { radius } from "../../ui/geometry";

/** Inline, provisional title and completion edits for a frozen task review selection. */
export function TaskReview(props: {
  readonly scope: TaskReviewScope;
  readonly baseline: readonly Task[];
  readonly tasks: readonly Task[];
  readonly onChange: (tasks: readonly Task[]) => void;
}) {
  const theme = useTheme();
  const title = props.scope === "today" ? "Today" : "Open backlog";
  if (!props.tasks.length)
    return (
      <View style={styles.list}>
        <ActivityHeading title={title} />
        <Text style={{ color: theme.colors.muted }}>
          No open tasks in {props.scope === "today" ? "Today" : "the backlog"}.
        </Text>
      </View>
    );
  const originals = new Map(props.baseline.map((task) => [task.id, task]));
  const pending = props.tasks.filter((task) => {
    const old = originals.get(task.id);
    return old?.title !== task.title || old.status !== task.status;
  }).length;
  return (
    <View style={styles.list}>
      <ActivityHeading title={title} />
      <Text style={{ color: theme.colors.muted, fontSize: theme.type.meta }}>
        {props.tasks.length} tasks · {pending} changed
      </Text>
      {props.tasks.map((task) => {
        const original = originals.get(task.id);
        const changed =
          !!original && (original.title !== task.title || original.status !== task.status);
        const done = task.status === "done";
        return (
          <View
            key={task.id}
            style={[
              styles.row,
              { backgroundColor: changed ? theme.colors.pineSoft : theme.colors.canvas },
            ]}
          >
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel={`${done ? "Reopen" : "Complete"} ${task.title}`}
              accessibilityState={{ checked: done }}
              onPress={() =>
                props.onChange(
                  props.tasks.map((item) =>
                    item.id === task.id
                      ? {
                          ...item,
                          status: done ? (original?.status ?? "todo") : "done",
                          completedAt: done ? null : new Date().toISOString(),
                        }
                      : item,
                  ),
                )
              }
              style={styles.check}
            >
              <Ionicons
                name={done ? "checkmark-circle" : "ellipse-outline"}
                size={22}
                color={done ? theme.colors.pine : theme.colors.muted}
              />
            </Pressable>
            <TextInput
              accessibilityLabel={`Task title: ${task.title}`}
              multiline
              submitBehavior="blurAndSubmit"
              scrollEnabled={false}
              value={task.title}
              onChangeText={(value) =>
                props.onChange(
                  props.tasks.map((item) =>
                    item.id === task.id ? { ...item, title: value.replace(/[\r\n]+/g, " ") } : item,
                  ),
                )
              }
              style={[
                styles.input,
                { color: theme.colors.ink, textDecorationLine: done ? "line-through" : "none" },
              ]}
            />
          </View>
        );
      })}
    </View>
  );
}

/** Compact historical renderer for a validated task review receipt. */
export function ReviewReceipt(props: { readonly text: string }) {
  const theme = useTheme();
  const [expanded, setExpanded] = useState(false);
  const receipt: ReviewReceiptSnapshot | null = parseReviewReceipt(props.text);
  if (!receipt) return null;
  const { total, completed, reopened, renamed } = receipt.counts;
  const label = receipt.scope === "today" ? "Today" : "Open backlog";
  const changes = [
    completed && `${completed} completed`,
    reopened && `${reopened} reopened`,
    renamed && `${renamed} renamed`,
  ].filter(Boolean);
  return (
    <View style={styles.receipt}>
      <Pressable
        style={{ minHeight: 48, justifyContent: "center" }}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
      >
        <Text style={{ color: theme.colors.ink, fontWeight: "600" }}>
          {expanded ? "▾" : "▸"} {label} · {total} tasks ·{" "}
          {changes.length ? changes.join(" · ") : "No changes"}
        </Text>
      </Pressable>
      {expanded
        ? receipt.changed.map((item) => (
            <Text key={item.id} style={{ color: theme.colors.ink, paddingVertical: 8 }}>
              {item.beforeTitle !== item.title ? item.beforeTitle + " → " : ""}
              {item.title}
              {item.status !== item.beforeStatus
                ? item.status === "done"
                  ? " · Completed"
                  : " · Reopened"
                : ""}
            </Text>
          ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  row: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 8,
    borderRadius: radius.control,
  },
  check: { minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center" },
  input: { flex: 1, minHeight: 48, fontSize: 16, lineHeight: 22, paddingVertical: 12 },
  receipt: { paddingVertical: 4 },
});
