import { textField } from "../../ui/inputStyle";
import { ActivityReceipt } from "./ActivityReceipt";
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
                textField(theme.colors),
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
export function ReviewReceipt(props: { readonly text: string; readonly at?: string }) {
  const theme = useTheme();
  const receipt: ReviewReceiptSnapshot | null = parseReviewReceipt(props.text);
  if (!receipt) return null;
  const { total, completed, reopened, renamed } = receipt.counts;
  const label = receipt.scope === "today" ? "Today" : "Open backlog";
  const metrics: [string, number][] = [
    ["Reviewed", total],
    ["Changed", receipt.changed.length],
    ["Completed", completed],
    ["Renamed", renamed],
  ];
  if (reopened) metrics.push(["Reopened", reopened]);
  const status = { todo: "To do", in_progress: "In progress", done: "Done", cancelled: "Cancelled" };
  return (
    <ActivityReceipt at={props.at} title={label} metrics={metrics}>
      {receipt.changed.length
        ? receipt.changed.map((item) => (
            <View
              key={item.id}
              style={{
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: theme.colors.line,
                paddingVertical: 12,
                gap: 4,
              }}
            >
              <Text style={{ color: theme.colors.ink }}>{item.title}</Text>
              {item.beforeTitle !== item.title ? (
                <Text style={{ color: theme.colors.muted }}>Renamed from “{item.beforeTitle}”</Text>
              ) : null}
              {item.beforeStatus !== item.status ? (
                <Text style={{ color: theme.colors.pine }}>
                  {status[item.beforeStatus]} → {status[item.status]}
                </Text>
              ) : null}
            </View>
          ))
        : null}
    </ActivityReceipt>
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
  check: { borderRadius: radius.round, minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center" },
  input: { flex: 1, minHeight: 48, fontSize: 16, lineHeight: 22, paddingVertical: 12 },
});
