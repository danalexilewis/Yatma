import type { ReactNode } from "react";
import { isTaskUpdate, selectTodayTasks } from "@yatma/core";
import { Link } from "expo-router";
import { Text, View } from "react-native";

import { useAssistantName, useTheme } from "../../theme/theme";
import { focus } from "../../ui/focus";
import { IconButton } from "../../ui/IconButton";
import { planSummary } from "../today/planSummary";
import { useStackPlayer } from "../player/PlayerProvider";
import { useTaskNavigation } from "../task/useTaskNavigation";

/** Link to the full day and retain direct access to linked mail. */
export function ConversationToday(props: {
  reviewAction: ReactNode;
  onHeight: (height: number) => void;
}) {
  const theme = useTheme();
  const assistantName = useAssistantName();
  const { state, date, dayId, entries } = useStackPlayer();
  const navigation = useTaskNavigation();
  if (!state.ready) return null;

  const tasks = selectTodayTasks(state.folded, date, dayId);
  const updated = new Set<string>();
  for (const item of state.folded.reviewItems.values()) {
    if (item.taskId && isTaskUpdate(item)) updated.add(item.taskId);
  }
  return (
    <View
      style={{ paddingHorizontal: 8, marginTop: 12 }}
      onLayout={(event) => props.onHeight(event.nativeEvent.layout.height)}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
        }}
      >
        <Link
          href="/today"
          accessibilityLabel="Open Today"
          style={{ color: theme.colors.pine, fontWeight: "600", paddingVertical: 12 }}
        >
          <Text {...focus.label}>Open Today →</Text>
        </Link>
        {props.reviewAction}
      </View>
      <Text style={{ color: theme.colors.muted }}>{planSummary(entries)}</Text>
      {tasks
        .filter((task) => updated.has(task.id))
        .map((task) => (
          <View key={task.id} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={{ flex: 1, color: theme.colors.ink }}>Updates for {task.title}</Text>
            <IconButton
              accessibilityLabel={`Updates from ${assistantName} for ${task.title}`}
              name="chatbubble-ellipses"
              size={19}
              color={theme.colors.pine}
              onPress={() => navigation.openTask(task.id, undefined, "updates")}
            />
          </View>
        ))}
    </View>
  );
}
