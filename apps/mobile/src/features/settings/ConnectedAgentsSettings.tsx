import { useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";

import { focus } from "../../ui/focus";
import { grokBotHandoffUrl } from "../../sync/grokBotLink";
import { useTheme } from "../../theme/theme";

/** Present the Grok Bot handoff without collecting routine credentials. */
export function ConnectedAgentsSettings() {
  const { colors, type, space } = useTheme();
  const [error, setError] = useState(false);

  async function openGrokBot() {
    setError(false);
    try {
      await Linking.openURL(grokBotHandoffUrl());
    } catch {
      setError(true);
    }
  }

  return (
    <View style={{ gap: space.gap }}>
      <Text accessibilityRole="header" style={{ color: colors.ink, fontSize: type.row }}>
        Grok Bot
      </Text>
      <Text style={{ color: colors.muted }}>
        Open Grok Bot to send an instruction from your Grok account. Yatma shares no task details.
      </Text>
      <Pressable accessibilityRole="link" onPress={() => void openGrokBot()}>
        <Text {...focus.label} style={{ color: colors.pine, paddingVertical: 12 }}>Open Grok Bot</Text>
      </Pressable>
      {error && (
        <Text accessibilityRole="alert" style={{ color: colors.ink }}>
          Open Grok Bot directly and sign in. Set a primary Bot if prompted.
        </Text>
      )}
    </View>
  );
}
