import { Ionicons } from "@expo/vector-icons";
import { Link } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { getSyncMeta, setSyncMeta } from "../../db/database";
import { useAssistantName, useTheme } from "../../theme/theme";
import { radius } from "../../ui/geometry";
import { usePersonalCloud } from "./workspaceContext";

const dismissedKey = "preference.cloudWelcomeDismissed";

/** An invitation in the empty conversation, never a message in the synced journal. */
export function CloudWelcome({ planning }: { planning?: boolean }) {
  const assistantName = useAssistantName();
  const { colors, type } = useTheme();
  const cloud = usePersonalCloud();
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    void getSyncMeta(dismissedKey).then(
      (value) => {
        if (active) setVisible(value !== "true");
      },
      () => {
        if (active) setVisible(true);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  async function dismiss() {
    try {
      await setSyncMeta(dismissedKey, "true");
      setVisible(false);
    } catch {
      setError(true);
    }
  }

  if (!planning && (!visible || cloud?.origin || cloud?.loading)) return null;

  return (
    <View style={[styles.welcome, { backgroundColor: colors.pineSoft }]}>
      <View style={styles.heading}>
        <Ionicons name="calendar-outline" size={26} color={colors.pine} />
        <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]}>
          {planning ? "Plan your day" : "Your tasks live on this device"}
        </Text>
      </View>
      <Text style={{ color: colors.ink, fontSize: type.row, lineHeight: 23 }}>
        {planning
          ? `Pick tasks yourself, or set up AI chat to plan with ${assistantName}.`
          : "Yatma saves your tasks as Markdown in your workspace folder. Choose which tasks to work on today."}
      </Text>
      <View style={styles.actions}>
        <Link href="/today?pick=1" asChild>
          <Pressable style={{ ...styles.button, backgroundColor: colors.pine }}>
            <Text style={{ color: colors.onPine, fontWeight: "600" }}>Pick tasks</Text>
          </Pressable>
        </Link>
        {planning ? (
          <Link href="/settings?section=ai-chat" asChild>
            <Pressable style={styles.button}>
              <Text style={{ color: colors.ink, fontWeight: "600" }}>Set up AI chat</Text>
            </Pressable>
          </Link>
        ) : (
          <Pressable accessibilityRole="button" onPress={dismiss} style={styles.button}>
            <Text style={{ color: colors.ink, fontWeight: "600" }}>Maybe later</Text>
          </Pressable>
        )}
      </View>
      {error && (
        <Text accessibilityRole="alert" style={{ color: colors.danger }}>
          Couldn’t save your choice. You can still use your tasks.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  welcome: { padding: 16, gap: 10, borderRadius: radius.card },
  heading: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: { flex: 1, fontSize: 20, fontWeight: "700", letterSpacing: -0.4 },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 4 },
  button: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: 16,
    borderRadius: radius.control,
  },
});
