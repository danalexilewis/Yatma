import {
  methodDef,
  type ClosedPrioritisationSession,
  type PrioritisationSession,
  type Task,
} from "@yatma/core";
import { useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { useAppStore } from "../../state/atoms";
import { approveAndStartPrioritisation } from "../../application/prioritisationSession";
import { ActivityReceipt } from "./ActivityReceipt";
import { ActivityHeading } from "./ActivityHeading";
import { useTheme } from "../../theme/theme";
import { TaskCover } from "../task/TaskCover";
import { compactCardMinHeight, prioritisationFillsPane } from "./prioritisationLayout";
import {
  CardPickBoard,
  EisenhowerBoard,
  ImportanceBoard,
  RankBoard,
  type PrioritisationActivity,
} from "./PrioritisationBoards";
import { radius } from "../../ui/geometry";

export { type PrioritisationActivity } from "./PrioritisationBoards";

/** In-thread activity card. Draft changes are owned by the conversation activity host. */
export function PrioritisationCard(props: {
  readonly session: PrioritisationSession;
  readonly messageId: string;
  readonly at?: string;
  readonly busy?: boolean;
  readonly paneHeight?: number;
  readonly activity?: PrioritisationActivity;
}) {
  const theme = useTheme();
  const store = useAppStore();
  const [approvalError, setApprovalError] = useState<string | null>(null);
  const [approving, setApproving] = useState(false);
  const { width } = useWindowDimensions();
  const fill = prioritisationFillsPane(props.activity?.paneWidth ?? width);
  const compactMinHeight = fill ? compactCardMinHeight(props.paneHeight ?? 0) : undefined;
  const session = props.session;
  if (session.status === "closed") return <ClosedReceipt at={props.at} session={session} />;
  if (session.status === "needs_approval") {
    return (
      <View
        style={[
          styles.card,
          { backgroundColor: theme.colors.surface, borderColor: theme.colors.line },
        ]}
      >
        <Text style={{ color: theme.colors.ink, fontWeight: "700", fontSize: theme.type.row }}>
          {methodDef(session.method).title} is not approved.
        </Text>
        <Text style={{ color: theme.colors.muted }}>
          Approve it to open this method in the thread.
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Approve ${methodDef(session.method).title} and start`}
          disabled={approving || props.busy}
          onPress={() => {
            setApproving(true);
            setApprovalError(null);
            void approveAndStartPrioritisation(store, {
              method: session.method,
              messageId: props.messageId,
            })
              .catch((cause: unknown) =>
                setApprovalError(
                  cause instanceof Error ? cause.message : "Could not start this activity.",
                ),
              )
              .finally(() => setApproving(false));
          }}
          style={[
            styles.approve,
            { backgroundColor: theme.colors.pine, opacity: approving ? 0.5 : 1 },
          ]}
        >
          <Text style={{ color: theme.colors.onPine, fontWeight: "700" }}>Approve and start</Text>
        </Pressable>
        {approvalError ? (
          <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
            {approvalError}
          </Text>
        ) : null}
      </View>
    );
  }
  const method = methodDef(session.method);
  const activity = props.activity;
  const intro = session.perspective?.trim() || method.intro;
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: activity ? "transparent" : theme.colors.surface,
          ...(compactMinHeight ? { minHeight: compactMinHeight } : null),
        },
      ]}
    >
      {activity ? (
        <ActivityHeading title={method.title} />
      ) : (
        <Text style={{ color: theme.colors.ink, fontWeight: "700", fontSize: theme.type.row }}>
          {method.title}
        </Text>
      )}
      <Text style={{ color: theme.colors.muted, fontSize: theme.type.meta }}>{intro}</Text>
      {activity ? (
        <View style={styles.board}>
          {session.method === "eisenhower" ? (
            <EisenhowerBoard activity={activity} disabled={Boolean(props.busy)} />
          ) : null}
          {session.method === "rank" ? (
            <RankBoard activity={activity} disabled={Boolean(props.busy)} />
          ) : null}
          {session.method === "cards" ? (
            <CardPickBoard activity={activity} paneHeight={props.paneHeight} disabled={Boolean(props.busy)} />
          ) : null}
          {session.method === "importance" ? (
            <ImportanceBoard activity={activity} disabled={Boolean(props.busy)} />
          ) : null}
        </View>
      ) : (
        <ReadOnlyOpen session={session} />
      )}
    </View>
  );
}

function ReadOnlyOpen(props: {
  readonly session: Extract<PrioritisationSession, { status: "open" }>;
}) {
  const theme = useTheme();
  const store = useAppStore();
  const ids = new Set(props.session.tasks.map((entry) => entry.id));
  const tasks = [...store.state.folded.tasks.values()].filter(
    (task: Task) => ids.has(task.id) && !task.deletedAt,
  );
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: theme.colors.muted }}>
        Read-only activity snapshot · {tasks.length} tasks
      </Text>
      {tasks.slice(0, 5).map((task) => (
        <View key={task.id} style={styles.snapshotTask}>
          <TaskCover task={task} size={28} />
          <Text style={{ color: theme.colors.ink, flex: 1 }}>{task.title}</Text>
        </View>
      ))}
      {tasks.length > 5 ? (
        <Text style={{ color: theme.colors.muted }}>+{tasks.length - 5} more</Text>
      ) : null}
    </View>
  );
}

function ClosedReceipt(props: {
  readonly session: ClosedPrioritisationSession;
  readonly at?: string;
}) {
  const theme = useTheme();
  const { session } = props;
  const method = methodDef(session.method);
  const items = session.items ?? [];
  const ranked = method.field === "position";
  function bucket(value: string | null) {
    return (
      method.buckets?.find((entry) => entry.id === value)?.short ??
      (method.field === "quadrant" ? "Unsorted" : "None")
    );
  }
  const hasRanks =
    ranked && items.length > 0 && items.every((item) => item.beforeRank !== undefined);
  const changed = session.changed;
  const metrics: [string, number][] = [];
  if (items.length) metrics.push(["Tasks", items.length]);
  metrics.push([ranked ? "Reordered" : "Changed", changed]);
  if (hasRanks) {
    metrics.push(
      ["Moved up", items.filter((item, index) => item.beforeRank! > index + 1).length],
      ["Moved down", items.filter((item, index) => item.beforeRank! < index + 1).length],
    );
  } else if (!ranked && items.length) {
    const assigned = items.filter((item) => item.value !== null).length;
    metrics.push(
      [
        session.method === "importance" ? "High priority" : "Do",
        items.filter((item) => item.value === (session.method === "importance" ? "high" : "do"))
          .length,
      ],
      [bucket(null), items.length - assigned],
    );
  } else if (!items.length) {
    for (const row of session.counts ?? []) metrics.push([bucket(row.bucket), row.count]);
  }
  return (
    <ActivityReceipt at={props.at} title={method.title} metrics={metrics}>
      {items.length
        ? items.map((item, index) => {
            const after = ranked ? `#${index + 1}` : bucket(item.value);
            const before = ranked
              ? item.beforeRank
                ? `#${item.beforeRank}`
                : undefined
              : item.beforeValue === undefined
                ? undefined
                : bucket(item.beforeValue);
            return (
              <View
                key={item.id}
                style={[styles.snapshotTask, { borderTopColor: theme.colors.line }]}
              >
                <TaskCover
                  task={{
                    id: item.id,
                    title: item.title,
                    notes: item.notes,
                    imageUrl: item.imageUrl,
                  }}
                  project={{ imageUrl: item.projectImageUrl }}
                  size={30}
                />
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={{ color: theme.colors.ink }}>{item.title}</Text>
                  <Text
                    style={{
                      color: before && before !== after ? theme.colors.pine : theme.colors.muted,
                    }}
                  >
                    {before === undefined
                      ? after
                      : before === after
                        ? `${after} · Unchanged`
                        : `${before} → ${after}`}
                  </Text>
                </View>
              </View>
            );
          })
        : null}
    </ActivityReceipt>
  );
}

const styles = StyleSheet.create({
  card: { paddingVertical: 12, gap: 8 },
  board: { gap: 8 },
  approve: {
    minHeight: 48,
    borderRadius: radius.control,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 12,
  },
  snapshotTask: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
});
