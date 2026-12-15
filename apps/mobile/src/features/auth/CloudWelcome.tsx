import { Ionicons } from "@expo/vector-icons";
import { Link } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { getSyncMeta, setSyncMeta } from "../../db/database";
import { useTheme } from "../../theme/theme";
import { radius } from "../../ui/geometry";
import { usePersonalCloud } from "./workspaceContext";

const dismissedKey = "preference.cloudWelcomeDismissed";

/** An invitation in the empty conversation, never a message in the synced journal. */
export function CloudWelcome() {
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

  if (!visible || cloud?.origin || cloud?.loading) return null;

  return (
    <View style={[styles.welcome, { backgroundColor: colors.pineSoft }]}>
      <View style={styles.heading}>
        <Ionicons name="cloud-outline" size={26} color={colors.pine} />
        <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]}>
          Your agent runs in the cloud
        </Text>
      </View>
      <Text style={{ color: colors.ink, fontSize: type.row, lineHeight: 23 }}>
        Yatma doesn’t host your workspace. Use your own Cloudflare account for storage and your own
        OpenRouter key for AI.
      </Text>
      <Text style={{ color: colors.ink, fontSize: type.row, lineHeight: 23 }}>
        Once a request reaches your agent, it can keep working even if your phone goes offline.
        Reconnect to see the results.
      </Text>
      <View style={styles.actions}>
        <Link href="/(auth)/sign-in" asChild>
          <Pressable style={{ ...styles.button, backgroundColor: colors.pine }}>
            <Text style={{ color: colors.onPine, fontWeight: "600" }}>Set up cloud storage</Text>
          </Pressable>
        </Link>
        <Pressable accessibilityRole="button" onPress={dismiss} style={styles.button}>
          <Text style={{ color: colors.ink, fontWeight: "600" }}>Maybe later</Text>
        </Pressable>
      </View>
      <Text style={{ color: colors.muted, lineHeight: 20 }}>
        You can use tasks and focus mode locally.
      </Text>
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
