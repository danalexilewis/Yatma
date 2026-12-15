import { Link } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Linking, Switch, Text, View } from "react-native";

import type { AlertKey } from "../../application/morningReviewPreference";
import { requestAlerts } from "../../application/notificationAccess";
import { useTheme } from "../../theme/theme";
import { useNotifications } from "../notifications/NotificationProvider";
import { useStackPlayer } from "../player/PlayerProvider";
import { Action } from "../today/TodayControls";

/** Switches save independently. Granting system permission never enables another reminder. */
export function NotificationSettings() {
  const { colors } = useTheme();
  const notifications = useNotifications();
  const { runtimeState, runtime } = useStackPlayer();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  if (!notifications) return null;
  const { preference, blocked, failed, refresh } = notifications;
  const { value } = preference;
  if (!value) {
    return preference.error ? (
      <Action label="Retry loading notifications" onPress={preference.retry} />
    ) : (
      <Text style={{ color: colors.muted }}>Loading notifications…</Text>
    );
  }

  async function toggle(key: AlertKey, enabled: boolean) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setError("");
    try {
      if (enabled && !(await requestAlerts(key))) {
        refresh();
        return;
      }
      if (!mounted.current) return;
      await preference.setAlert(key, enabled);
    } catch {
      setError("Couldn’t save this reminder. Try again.");
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  const options: { key: AlertKey; title: string; detail: string }[] = [
    {
      key: "reviewAlerts",
      title: "Morning review",
      detail: `At ${value.time} local time, unless you’ve already reviewed today’s plan.`,
    },
    {
      key: "timeAlerts",
      title: "Focus timers",
      detail: "When your planned work or break time runs out. You decide when to finish.",
    },
    {
      key: "expectationAlerts",
      title: "Waiting for",
      detail: `On the due date of a contact’s expectation, at the time you set or at ${value.time}.`,
    },
  ];

  return (
    <View style={{ gap: 20 }}>
      <Text style={{ color: colors.muted, lineHeight: 20 }}>
        Reminders work offline on this device. Task titles, names and notes stay private.
      </Text>
      {options.map(({ key, title, detail }) => (
        <View
          key={key}
          style={{ flexDirection: "row", alignItems: "center", gap: 16, minHeight: 48 }}
        >
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: colors.ink, fontSize: 16, fontWeight: "600" }}>{title}</Text>
            <Text style={{ color: colors.muted, lineHeight: 20 }}>{detail}</Text>
          </View>
          <Switch
            accessibilityLabel={title}
            accessibilityHint={detail}
            disabled={saving}
            value={value[key]}
            onValueChange={(enabled) => void toggle(key, enabled)}
          />
        </View>
      ))}
      <Link
        href="/settings?section=morning-review"
        style={{ color: colors.pine, fontWeight: "600", paddingVertical: 14 }}
      >
        Change morning review time
      </Link>
      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger }}>
          {error}
        </Text>
      ) : null}
      {blocked ? (
        <View>
          <Text accessibilityRole="alert" style={{ color: colors.ink }}>
            Allow notifications for Yatma in your phone settings, then turn on the reminders you
            want.
          </Text>
          <Action
            label="Open phone settings"
            onPress={() => {
              void Linking.openSettings().catch(() =>
                setError("Open Settings on your phone and choose Yatma."),
              );
            }}
          />
        </View>
      ) : failed || (value.timeAlerts && runtimeState.reminder === "unavailable") ? (
        <View>
          <Text accessibilityRole="alert" style={{ color: colors.danger }}>
            Some reminders couldn’t be scheduled. Your timer and plan still work.
          </Text>
          <Action
            label="Retry notifications"
            onPress={() => {
              refresh();
              void runtime.reconcile();
            }}
          />
        </View>
      ) : null}
    </View>
  );
}
