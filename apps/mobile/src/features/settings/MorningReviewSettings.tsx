import { useState } from "react";
import { Pressable, Switch, Text, TextInput, View } from "react-native";

import { useMorningReviewPreference } from "../../application/morningReviewPreference";
import { useTheme } from "../../theme/theme";
import { radius, stroke } from "../../ui/geometry";

/** Configures the local Home prompt independently from Conversation invitations. */
export function MorningReviewSettings() {
  const { colors } = useTheme();
  const preference = useMorningReviewPreference();
  const [draft, setDraft] = useState<{ enabled: boolean; time: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const value = draft ?? preference.value;

  async function save() {
    if (!value || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      await preference.save(value);
      setDraft(null);
      setFeedback("Morning review settings saved.");
    } catch (error) {
      setFeedback(error instanceof Error && error.message.startsWith("Enter a time")
        ? error.message : "Could not save Morning review settings. Try again.");
    } finally {
      setSaving(false);
    }
  }

  if (!value) {
    return preference.error ? (
      <View style={{ gap: 8 }}>
        <Text accessibilityRole="alert" style={{ color: colors.danger }}>{preference.error}</Text>
        <Pressable accessibilityRole="button" onPress={preference.retry} style={{ minHeight: 44, justifyContent: "center" }}>
          <Text style={{ color: colors.ink }}>Retry Morning review settings</Text>
        </Pressable>
      </View>
    ) : <Text style={{ color: colors.muted }}>Loading Morning review settings…</Text>;
  }

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Switch
          accessibilityLabel="Show morning review on Home"
          disabled={saving}
          value={value.enabled}
          onValueChange={(enabled) => setDraft({ enabled, time: value.time })}
        />
        <Text style={{ color: colors.ink, flexShrink: 1 }}>Show morning review on Home</Text>
      </View>
      <Text style={{ color: colors.muted }}>Start time in local time (24-hour HH:MM)</Text>
      <TextInput
        accessibilityLabel="Morning review start time, 24-hour HH:MM"
        autoCapitalize="none"
        autoCorrect={false}
        editable={!saving}
        value={value.time}
        onChangeText={(time) => setDraft({ enabled: value.enabled, time })}
        style={{
          color: colors.ink, borderColor: colors.line, borderWidth: stroke.outline,
          borderRadius: radius.control, paddingHorizontal: 10, minHeight: 44, maxWidth: 150,
        }}
      />
      <Pressable
        accessibilityRole="button"
        disabled={!draft || saving}
        onPress={() => void save()}
        style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start", opacity: !draft || saving ? 0.5 : 1 }}
      >
        <Text style={{ color: colors.ink }}>{saving ? "Saving…" : "Save morning review settings"}</Text>
      </Pressable>
      {feedback ? (
        <Text accessibilityLiveRegion="polite" style={{ color: colors.muted }}>{feedback}</Text>
      ) : null}
    </View>
  );
}
