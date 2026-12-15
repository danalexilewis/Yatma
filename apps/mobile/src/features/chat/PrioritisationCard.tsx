import {
  formatClosedSummary,
  methodDef,
  type ClosedPrioritisationSession,
  type PrioritisationSession,
  type Task,
} from "@yatma/core";
import { useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { useAppStore } from "../../state/atoms";
import { approveAndStartPrioritisation } from "../../application/prioritisationSession";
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
  if (session.status === "closed") return <ClosedReceipt session={session} />;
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
            <CardPickBoard activity={activity} disabled={Boolean(props.busy)} />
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

function ClosedReceipt(props: { readonly session: ClosedPrioritisationSession }) {
  const theme = useTheme();
  const [expanded, setExpanded] = useState(false);
  const method = methodDef(props.session.method);
  const items = props.session.items ?? [];
  const summary = formatClosedSummary(props.session).replace(`${method.title} · `, "");
  return (
    <View
      style={[
        styles.card,
        { borderColor: theme.colors.line, backgroundColor: theme.colors.surface },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${expanded ? "Hide" : "Show"} ${method.title} snapshot`}
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
        style={styles.disclosure}
      >
        <Text style={{ color: theme.colors.ink, fontWeight: "700", fontSize: theme.type.row }}>
          {expanded ? "▾" : "▸"} {method.title}
        </Text>
        <Text style={{ color: theme.colors.muted, flex: 1 }}>{summary}</Text>
      </Pressable>
      {expanded ? (
        <View style={styles.snapshotList}>
          {items.length ? (
            items.map((item, index) => (
              <View key={item.id} style={styles.snapshotTask}>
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
                <Text style={{ color: theme.colors.ink, flex: 1 }}>
                  {method.field === "position" ? `${index + 1}. ` : ""}
                  {item.title}
                </Text>
                {method.field !== "position" ? (
                  <Text style={{ color: theme.colors.muted }}>
                    {method.buckets?.find((b) => b.id === item.value)?.short ??
                      (method.field === "quadrant" ? "Unsorted" : "None")}
                  </Text>
                ) : null}
              </View>
            ))
          ) : (
            <Text style={{ color: theme.colors.muted }}>No saved task snapshot.</Text>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { paddingVertical: 12, gap: 8 },
  board: { gap: 8 },
  disclosure: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10 },
  approve: {
    minHeight: 48,
    borderRadius: radius.control,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 12,
  },
  snapshotList: { gap: 4, paddingTop: 6 },
  snapshotTask: { minHeight: 40, flexDirection: "row", alignItems: "center", gap: 8 },
});
