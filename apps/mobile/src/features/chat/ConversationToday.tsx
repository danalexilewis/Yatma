import { isTaskUpdate, selectTodayTasks } from "@yatma/core";
import { Pressable, Text, View } from "react-native";

import { useTheme } from "../../theme/theme";
import { IconButton } from "../../ui/IconButton";
import { useStackPlayer } from "../player/PlayerProvider";
import { useTaskNavigation } from "../task/useTaskNavigation";

/** Live personal day at the end of the thread, independent of saved messages. */
export function ConversationToday(props: {
  onHeight: (height: number) => void;
}) {
  const theme = useTheme();
  const { state, date, dayId } = useStackPlayer();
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
      <View nativeID="conversation-today" tabIndex={-1} style={{ minHeight: 36, justifyContent: "center" }}>
        <Text
          role="heading"
          style={{ color: theme.colors.ink, fontSize: 16, fontWeight: "600" }}
        >
          Today
        </Text>
      </View>
      {!tasks.length && (
        <Text style={{ color: theme.colors.muted }}>No tasks planned for today</Text>
      )}
      {tasks.map((task) => (
        <View
          key={task.id}
          style={{
            flexDirection: "row",
            alignItems: "center",
            borderTopWidth: 1,
            borderColor: theme.colors.line,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open task: ${task.title}`}
            onPress={() => navigation.openTask(task.id)}
            style={({ pressed }) => ({
              flex: 1,
              minHeight: theme.touch,
              justifyContent: "center",
              paddingVertical: 6,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Text numberOfLines={2} style={{ color: theme.colors.ink, fontSize: 15 }}>
              {task.title}
            </Text>
          </Pressable>
          {updated.has(task.id) && (
            <IconButton
              accessibilityLabel={`Updates from Yatma for ${task.title}`}
              name="chatbubble-ellipses"
              size={19}
              color={theme.colors.pine}
              onPress={() => navigation.openTask(task.id, undefined, "updates")}
            />
          )}
        </View>
      ))}
    </View>
  );
}
