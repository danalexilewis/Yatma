import { selectTaskCatalog, type TaskId } from "@yatma/core";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useStackPlayer } from "../player/PlayerProvider";
import { useAppStore } from "../../state/atoms";
import { useTheme } from "../../theme/theme";
import { IconButton } from "../../ui";
import { stroke } from "../../ui/geometry";

/** Schedule or unschedule open tasks without leaving Today. */
export function TodaySchedulePicker() {
  const store = useAppStore();
  const player = useStackPlayer();
  const theme = useTheme();
  const [scheduling, setScheduling] = useState<TaskId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const tasks = selectTaskCatalog([...store.state.folded.tasks.values()], {
    query: "",
    status: "open",
    sort: "priority",
    due: "all",
    today: player.date,
  });

  async function toggle(taskId: TaskId) {
    if (scheduling) return;
    setScheduling(taskId);
    setError(null);
    try {
      if (store.state.folded.tasks.get(taskId)?.scheduledDate === player.date)
        await player.daily.scheduleTask(taskId, null, player.date, player.timezone);
      else await player.daily.scheduleTask(taskId, player.date, player.date, player.timezone);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update scheduling.");
    } finally {
      setScheduling(null);
    }
  }

  return (
    <View style={styles.list}>
      {error ? (
        <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
          {error}
        </Text>
      ) : null}
      {tasks.length ? (
        tasks.map((task) => {
          const onToday = task.scheduledDate === player.date;
          return (
            <View
              key={task.id}
              style={[styles.row, { borderBottomColor: theme.colors.line }]}
            >
              <Text
                style={{
                  flex: 1,
                  color: theme.colors.ink,
                  fontSize: 15,
                  fontWeight: "600",
                  paddingVertical: 12,
                }}
              >
                {task.title}
              </Text>
              <IconButton
                name="today-outline"
                tooltip={onToday ? "Unschedule from Today" : "Schedule for today"}
                accessibilityLabel={
                  onToday
                    ? `Unschedule ${task.title} from Today`
                    : `Schedule ${task.title} for today`
                }
                color={onToday ? theme.colors.pine : undefined}
                disabled={scheduling !== null}
                onPress={() => void toggle(task.id)}
              />
            </View>
          );
        })
      ) : (
        <Text style={{ color: theme.colors.muted, paddingVertical: 12 }}>
          Use Add task above to plan your first task.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 4, paddingBottom: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: stroke.divider,
    minHeight: 44,
  },
});
