import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { changeFolder, currentFolder, reconnectFolder } from "../../db/phoneFolder";
import { useTheme } from "../../theme/theme";
import { radius } from "../../ui/geometry";

export function TaskFolderSettings({ onConnected }: { onConnected?: () => void } = {}) {
  const theme = useTheme();
  const [folder, setFolder] = useState<Awaited<ReturnType<typeof currentFolder>>>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    void currentFolder()
      .then((value) => {
        if (alive) setFolder(value);
      })
      .catch(() => {
        if (alive) setError("Could not read folder settings.");
      });
    return () => {
      alive = false;
    };
  }, []);
  async function run(action: () => Promise<void>, connecting = false) {
    setBusy(true);
    setError("");
    try {
      await action();
      setFolder(await currentFolder());
      if (connecting) onConnected?.();
    } catch (reason) {
      if (!/cancel/i.test(String(reason))) {
        const message = reason instanceof Error ? reason.message : "";
        setError(
          /^(Possible provider conflict copy|Duplicate linked|Folder changed|Missing |Invalid linked |Provider changed document name)/.test(
            message,
          )
            ? message
            : folder
              ? "Check access to the same folder and retry."
              : "Choose an empty writable folder. If setup stopped, check for copied files before retrying.",
        );
      }
    } finally {
      setBusy(false);
    }
  }
  function button(label: string, action: () => Promise<void>, connecting = false) {
    return (
      <Pressable
        accessibilityRole="button"
        disabled={busy || folder === undefined}
        onPress={() => void run(action, connecting)}
        style={{
          padding: 14,
          borderRadius: radius.control,
          backgroundColor: theme.colors.pine,
          opacity: busy ? 0.6 : 1,
        }}
      >
        <Text style={{ color: theme.colors.onPine, textAlign: "center", fontWeight: "600" }}>
          {label}
        </Text>
      </Pressable>
    );
  }
  return (
    <View style={{ gap: 10 }}>
      <Text style={{ fontWeight: "600", color: theme.colors.ink }}>Workspace folder</Text>
      <Text style={{ color: theme.colors.muted }}>
        {folder
          ? `Using ${folder.name}. Disconnecting keeps your files and the app’s copy. Choose a workspace folder again to reopen Yatma.`
          : "Choose an empty folder on your phone for projects and tasks, including unassigned and deleted tasks. Chat history and settings stay in app storage."}
      </Text>
      {folder?.layout === "legacy" && (
        <Text style={{ color: theme.colors.muted }}>
          This folder uses the original task-only layout. Disconnect and choose a new empty folder
          to include projects.
        </Text>
      )}
      <Text style={{ color: theme.colors.muted }}>
        <Text style={{ fontWeight: "600" }}>Use this folder with one writer at a time.</Text> Shared
        drives are untested for collaboration. Two people or devices editing together can overwrite
        changes or create duplicate files. Anyone with folder access can read task notes and deleted
        tasks. Keep a separate backup.
      </Text>
      {folder && button("Reconnect folder", reconnectFolder)}
      {button(
        folder ? "Disconnect folder" : "Choose workspace folder",
        () => changeFolder(!folder),
        !folder,
      )}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}
