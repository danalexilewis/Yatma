import { useEffect, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { changeFolder, currentFolder, reconnectFolder } from "../../db/phoneFolder";
import { useTheme } from "../../theme/theme";
import { radius } from "../../ui/geometry";

function folderError(reason: unknown, name?: string) {
  const message = reason instanceof Error ? reason.message : "";
  if (reason instanceof Error && reason.name === "AbortError") return "";
  // Expo also reports a cancelled pick when iOS refuses a security-scoped grant.
  if (/cancel/i.test(message))
    return "No folder selected. If you chose one, check that Yatma has permission to open it.";
  if (message === "Choose an empty folder")
    return "That folder already contains files. Create a new empty folder and choose it instead.";
  if (
    /^(Possible provider conflict copy|Duplicate linked|Folder changed|Missing |Invalid linked |Provider changed document name)/.test(
      message,
    )
  )
    return message;
  if (name) return `Check access to “${name}” and choose that same folder again.`;
  if (/permission|access denied|not allowed|EACCES|EPERM|read.only/i.test(message))
    return "Yatma needs permission to save tasks here. Allow access or choose another empty folder.";
  return "Choose an empty writable folder. If setup stopped, check for copied files before retrying.";
}

export function TaskFolderSettings({ onConnected }: { onConnected?: () => void }) {
  const theme = useTheme();
  const [folder, setFolder] = useState<Awaited<ReturnType<typeof currentFolder>>>();
  const [attempt, setAttempt] = useState(0);
  const [about, setAbout] = useState(false);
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
  }, [attempt]);
  async function run(action: () => Promise<void>, connecting = false) {
    setBusy(true);
    setError("");
    try {
      await action();
      setFolder(await currentFolder());
      if (connecting) onConnected?.();
    } catch (reason) {
      setError(folderError(reason, folder?.name));
    } finally {
      setBusy(false);
    }
  }
  function button(
    label: string,
    action: () => Promise<void>,
    connecting = false,
    secondary = false,
  ) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ busy, disabled: busy || folder === undefined }}
        disabled={busy || folder === undefined}
        onPress={() => void run(action, connecting)}
        style={{
          padding: 14,
          borderRadius: radius.control,
          backgroundColor: secondary ? theme.colors.surface : theme.colors.pine,
          opacity: busy ? 0.6 : 1,
        }}
      >
        <Text
          style={{
            fontSize: theme.type.row,
            color: secondary ? theme.colors.danger : theme.colors.onPine,
            textAlign: "center",
            fontWeight: "600",
          }}
        >
          {label}
        </Text>
      </Pressable>
    );
  }
  const { colors, type } = theme;
  const copy = { fontSize: type.row, color: colors.muted };
  if (folder === undefined) {
    return (
      <View>
        <Text style={copy}>{error || "Opening your folder…"}</Text>
        {error ? (
          <Pressable
            accessibilityRole="button"
            style={{ paddingVertical: 16 }}
            onPress={() => {
              setError("");
              setAttempt((value) => value + 1);
            }}
          >
            <Text style={{ color: colors.pine }}>Retry</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }
  return (
    <View style={{ gap: 16, width: "100%", maxWidth: 520, alignSelf: "center" }}>
      <Text
        accessibilityRole="header"
        style={{
          fontSize: onConnected ? 24 : type.row,
          fontWeight: "600",
          color: colors.ink,
        }}
      >
        {folder || !onConnected ? "Workspace folder" : "Choose where to save your tasks"}
      </Text>
      {folder ? (
        <>
          <Text style={copy}>
            Using {folder.name}. Disconnecting keeps your files and Yatma’s copy. You’ll need to
            choose a folder again when you reopen Yatma.
          </Text>
          {folder.layout === "legacy" ? (
            <Text style={copy}>
              This folder holds tasks only. Disconnect and choose a new empty folder to include
              projects.
            </Text>
          ) : (
            button("Reconnect folder", reconnectFolder)
          )}
        </>
      ) : (
        <>
          <Text style={copy}>
            {Platform.OS === "ios"
              ? "In Files, create an empty folder called Yatma under On My iPhone, then open it. You can work offline."
              : "Create an empty folder called Yatma on your device, then select it. You can work offline."}
          </Text>
          <Text style={copy}>
            Keep this folder private. Anyone with access can read notes and deleted tasks. Edit from
            one device at a time.
          </Text>
        </>
      )}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger }}>
          {error}
        </Text>
      ) : null}
      {button(
        folder ? "Disconnect folder" : "Choose folder",
        () => changeFolder(!folder),
        !folder,
        !!folder,
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: about }}
        onPress={() => setAbout(!about)}
        style={{ minHeight: 48, justifyContent: "center" }}
      >
        <Text style={{ color: colors.pine, fontWeight: "600", fontSize: type.row }}>
          {about ? "Hide file details" : "About your files"}
        </Text>
      </Pressable>
      {about ? (
        <Text style={copy}>
          Yatma saves projects and tasks as Markdown files. Chat history and settings stay in the
          app. Editing from two places at once can overwrite changes or create duplicates. Keep a
          separate backup.
        </Text>
      ) : null}
    </View>
  );
}
