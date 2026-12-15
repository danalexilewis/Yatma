import { useState } from "react";
import { Platform, Pressable, Switch, Text, TextInput, View } from "react-native";

import { requestExpectationAlerts } from "../../application/expectationReminders";
import {
  useMorningReviewPreference,
  type MorningSchedule,
} from "../../application/morningReviewPreference";
import { ChoiceMenu } from "../../ui/ChoiceMenu";
import { useTheme } from "../../theme/theme";
import { radius, stroke } from "../../ui/geometry";

/** Configures the local Home prompt independently from Conversation invitations. */
export function MorningReviewSettings() {
  const { colors } = useTheme();
  const preference = useMorningReviewPreference();
  const [draft, setDraft] = useState<MorningSchedule | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const value = draft ?? preference.value;

  async function save() {
    if (!value || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      if (
        value.expectationAlerts &&
        !preference.value?.expectationAlerts &&
        !(await requestExpectationAlerts())
      ) {
        setFeedback("Allow notifications for Yatma in your phone settings to enable reminders.");
        return;
      }
      await preference.save(value);
      setDraft(null);
      setFeedback("Morning review settings saved.");
    } catch (error) {
      setFeedback(
        error instanceof Error && error.message.startsWith("Enter a time")
          ? error.message
          : "Could not save Morning review settings. Try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (!value) {
    return preference.error ? (
      <View style={{ gap: 8 }}>
        <Text accessibilityRole="alert" style={{ color: colors.danger }}>
          {preference.error}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={preference.retry}
          style={{ minHeight: 44, justifyContent: "center" }}
        >
          <Text style={{ color: colors.ink }}>Retry Morning review settings</Text>
        </Pressable>
      </View>
    ) : (
      <Text style={{ color: colors.muted }}>Loading Morning review settings…</Text>
    );
  }

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Switch
          accessibilityLabel="Show morning review on Home"
          disabled={saving}
          value={value.enabled}
          onValueChange={(enabled) => setDraft({ ...value, enabled })}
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
        onChangeText={(time) => setDraft({ ...value, time })}
        style={{
          color: colors.ink,
          borderColor: colors.line,
          borderWidth: stroke.outline,
          borderRadius: radius.control,
          paddingHorizontal: 10,
          minHeight: 44,
          maxWidth: 150,
        }}
      />
      {Platform.OS !== "web" && (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Switch
              accessibilityLabel="Remind me about expectations"
              disabled={saving}
              value={value.expectationAlerts}
              onValueChange={(expectationAlerts) => setDraft({ ...value, expectationAlerts })}
            />
            <Text style={{ color: colors.ink, flexShrink: 1 }}>Remind me about expectations</Text>
          </View>
          <Text style={{ color: colors.muted }}>
            Get a phone alert at the time set on each expectation, or at the morning review time
            above. Names and details stay private.
          </Text>
        </>
      )}
      <Text style={{ color: colors.muted }}>Drag a task to this side to choose a future date</Text>
      <View style={{ maxWidth: 200 }}>
        <ChoiceMenu
          field
          label={value.futureSide === "right" ? "Right" : "Left"}
          accessibilityLabel="Future drop side"
          disabled={saving}
          groups={[
            {
              options: (["left", "right"] as const).map((futureSide) => ({
                label: futureSide === "right" ? "Right" : "Left",
                selected: value.futureSide === futureSide,
                onPress: () => setDraft({ ...value, futureSide }),
              })),
            },
          ]}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        disabled={!draft || saving}
        onPress={() => void save()}
        style={{
          minHeight: 44,
          justifyContent: "center",
          alignSelf: "flex-start",
          opacity: !draft || saving ? 0.5 : 1,
        }}
      >
        <Text style={{ color: colors.ink }}>
          {saving ? "Saving…" : "Save morning review settings"}
        </Text>
      </Pressable>
      {feedback ? (
        <Text accessibilityLiveRegion="polite" style={{ color: colors.muted }}>
          {feedback}
        </Text>
      ) : null}
    </View>
  );
}
