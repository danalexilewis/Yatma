import { useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { shareEventsJsonl } from "../../export/jsonl";
import { useTheme } from "../../theme/theme";
import { radius } from "../../ui/geometry";

/** Keep account actions mutually exclusive and require confirmation on every platform. */
export function AccountActions(props: {
  readonly signedIn: boolean;
  readonly onDeleteAccount: () => Promise<void>;
  readonly onSignOut: () => Promise<void>;
}) {
  const theme = useTheme();
  const [confirming, setConfirming] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  async function run(action: () => Promise<void>, message: string) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setFailure(null);
    try {
      await action();
      setConfirming(false);
    } catch {
      setFailure(message);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  function button(title: string, onPress: () => void, danger = false) {
    return (
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={onPress}
        style={{
          padding: 14,
          opacity: busy ? 0.6 : 1,
          borderRadius: radius.control,
          backgroundColor: danger ? theme.colors.danger : theme.colors.pine,
        }}
      >
        <Text
          style={{
            color: danger ? "#fff" : theme.colors.onPine,
            fontWeight: "600",
            textAlign: "center",
          }}
        >
          {title}
        </Text>
      </Pressable>
    );
  }

  return (
    <View style={{ gap: 12, marginTop: 12 }}>
      {failure && (
        <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
          {failure}
        </Text>
      )}
      <Text style={{ color: theme.colors.muted }}>Save a copy of your history as a JSONL file.</Text>
      {button(
        "Export task history",
        () => void run(shareEventsJsonl, "Export failed. Check file access and try again."),
      )}
      {props.signedIn && (
        <>
          {button(
            "Sign out",
            () => void run(props.onSignOut, "Could not sign out. Reconnect and try again."),
          )}
          {confirming ? (
            <>
              <Text style={{ color: theme.colors.ink }}>
                Permanently delete your Yatma sign-in and local data on this device? This also
                clears history and uploads on the linked Worker. Unlinked storage, other devices
                and Cloudflare resources must be cleared separately.
              </Text>
              {button("Cancel", () => setConfirming(false))}
              {button(
                "Confirm deletion",
                () =>
                  void run(
                    props.onDeleteAccount,
                    "Deletion could not be confirmed. Some data may already have been removed. Reconnect and retry deletion.",
                  ),
                true,
              )}
            </>
          ) : (
            button("Delete account", () => setConfirming(true), true)
          )}
        </>
      )}
    </View>
  );
}
