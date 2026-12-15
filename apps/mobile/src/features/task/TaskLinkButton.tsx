import type { Task } from "@yatma/core";
import { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { focus } from "../../ui/focus";
import { useTheme } from "../../theme/theme";
import { writeClipboard } from "../../ui/clipboard";
import { radius } from "../../ui/geometry";

/** The visible code can change, so links always use the permanent task ID. */
export function TaskLinkButton({ task, quiet = false }: { task: Task; quiet?: boolean }) {
  const theme = useTheme();
  const [feedback, setFeedback] = useState("");
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(""), 1800);
    return () => clearTimeout(timer);
  }, [feedback]);

  async function copyLink() {
    try {
      const root = Platform.OS === "web" ? window.location.origin + "/" : "yatma://";
      await writeClipboard(root + "task/" + task.id);
      setFeedback("Copied");
    } catch {
      setFeedback("Failed");
    }
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Copy task link for ${task.title} (${task.taskCode ?? task.id})`}
      {...(Platform.OS === "web" ? { dataSet: { tooltip: "Copy task link" } } : {})}
      onPress={() => void copyLink()}
      style={[styles.link, quiet && { minHeight: 48, minWidth: 48 }]}
    >
      <Text
        numberOfLines={1}
        {...focus.mark}
        adjustsFontSizeToFit
        accessibilityLiveRegion="polite"
        style={[
          !quiet && styles.badge,
          styles.label,
          quiet
            ? { color: theme.colors.muted, paddingHorizontal: 0, textAlign: "left" }
            : { backgroundColor: theme.colors.wash, color: theme.colors.pine },
        ]}
      >
        {feedback || task.taskCode || task.id}
      </Text>
    </Pressable>
  );
}

export function TaskLinkSkeleton() {
  const theme = useTheme();
  return (
    <View style={styles.link}>
      <View style={[styles.badge, { height: 22, backgroundColor: theme.colors.line }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  link: { minHeight: 44, justifyContent: "center", marginRight: 8 },
  badge: { width: 66, borderRadius: radius.detail },
  label: {
    fontSize: 11,
    fontWeight: "600",
    paddingHorizontal: 6,
    paddingVertical: 4,
    textAlign: "center",
  },
});
