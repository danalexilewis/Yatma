import { selectTaskUpdates } from "@yatma/core";
import { useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";

import { useFoldedState } from "../../state/atoms";
import { useAssistantName, useTheme } from "../../theme/theme";

/** Read-only, source-backed updates remain available after opening the task. */
export function TaskUpdates({ taskId }: { readonly taskId: string }) {
  const folded = useFoldedState();
  const { colors } = useTheme();
  const assistantName = useAssistantName();
  const [failed, setFailed] = useState<string | null>(null);
  const updates = selectTaskUpdates(folded.reviewItems, taskId);
  if (!updates.length) return null;

  return (
    <View style={{ gap: 12, marginVertical: 16 }}>
      <Text
        accessibilityRole="header"
        style={{ color: colors.ink, fontSize: 18, fontWeight: "600" }}
      >
        Updates from {assistantName}
      </Text>
      {updates.map((item) => {
        const url = item.sourceUrl;
        const excerpt = item.sourceText?.trim() || item.title;
        return (
          <View key={item.id} style={{ gap: 4 }}>
            <Text style={{ color: colors.muted }}>
              Gmail · {new Date(item.receivedAt).toLocaleString()}
            </Text>
            <Text style={{ color: colors.ink }}>
              {excerpt.length > 360 ? excerpt.slice(0, 359) + "…" : excerpt}
            </Text>
            {url && /^https:\/\/mail\.google\.com\//i.test(url) ? (
              <Pressable
                accessibilityRole="link"
                style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}
                onPress={() => {
                  setFailed(null);
                  void Linking.openURL(url).catch(() => setFailed(item.id));
                }}
              >
                <Text style={{ color: colors.pine }}>Open original email</Text>
              </Pressable>
            ) : null}
            {failed === item.id ? (
              <Text accessibilityRole="alert" style={{ color: colors.danger }}>
                Could not open the email.
              </Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
