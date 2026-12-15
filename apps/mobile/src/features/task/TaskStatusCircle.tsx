import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { focus } from "../../ui/focus";
import { SpringMark } from "../../ui/Motion";
import { useTaskInteraction } from "./useTaskInteraction";
import { useTheme } from "../../theme/theme";
import { radius, stroke } from "../../ui/geometry";

/** Completes or reopens a live task through the shared interaction coordinator. */
export function TaskStatusCircle(props: {
  readonly taskId: string;
  readonly fallbackLabel: string;
}) {
  const theme = useTheme();
  const interaction = useTaskInteraction(props.taskId);
  const task = interaction.task;
  const disabled = interaction.pending || interaction.availability !== "available";
  const cancelled = task?.status === "cancelled";
  const completed = task?.status === "done" || cancelled;
  const label = task?.title ?? props.fallbackLabel;
  async function changeStatus() {
    try {
      await interaction.setStatus(completed ? "todo" : "done");
    } catch {
      /* The account coordinator exposes the retryable error to every occurrence. */
    }
  }
  return (
    <Pressable
      onPress={(event) => {
        event.stopPropagation();
        void changeStatus();
      }}
      disabled={disabled}
      accessibilityRole="checkbox"
      aria-checked={completed}
      aria-disabled={disabled}
      aria-busy={interaction.pending}
      accessibilityLabel={`${completed ? "Reopen" : "Complete"} ${label}`}
      accessibilityState={{ checked: completed, disabled, busy: interaction.pending }}
      style={styles.checkTarget}
    >
      <SpringMark
        active={task?.status === "done"}
        {...focus.mark}
        style={[
          styles.circle,
          {
            borderColor: completed ? theme.colors.pine : theme.colors.muted,
            backgroundColor: completed ? theme.colors.pine : "transparent",
            opacity: disabled ? 0.5 : 1,
          },
        ]}
      >
        {completed ? (
          <Ionicons
            name={cancelled ? "close" : "checkmark"}
            size={14}
            color={theme.colors.onPine}
          />
        ) : null}
      </SpringMark>
    </Pressable>
  );
}

export function TaskStatusSkeleton() {
  const theme = useTheme();
  return (
    <View style={styles.checkTarget}>
      <View
        style={[
          styles.circle,
          { borderColor: theme.colors.line, backgroundColor: theme.colors.wash },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  checkTarget: { width: 44, minHeight: 48, alignItems: "center", justifyContent: "center" },
  circle: {
    width: 22,
    height: 22,
    borderWidth: stroke.indicator,
    borderRadius: radius.round,
    alignItems: "center",
    justifyContent: "center",
  },
});
