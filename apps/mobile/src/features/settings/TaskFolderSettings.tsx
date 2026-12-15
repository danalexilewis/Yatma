import { useEffect, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { supportsFolderPicker } from "../../db/folderHandle.web";
import { changeFolder, currentFolder, reconnectFolder } from "../../db/phoneFolder.web";
import { useTheme } from "../../theme/theme";
import { radius } from "../../ui/geometry";
import { focus } from "../../ui/focus";

const providers = {
  google: { name: "Google Drive", guide: "https://support.google.com/drive/answer/10838124" },
  icloud: { name: "iCloud Drive", guide: "https://support.apple.com/en-us/118443" },
  dropbox: { name: "Dropbox", guide: "https://help.dropbox.com/installs/locate-dropbox-folder" },
  onedrive: { name: "OneDrive", guide: "https://support.microsoft.com/en-us/onedrive/sync-your-computer-s-files-and-folders-with-onedrive" },
};

type CloudFolder = { provider: keyof typeof providers; path: string };

function isCloudFolder(value: unknown): value is CloudFolder {
  if (!value || typeof value !== "object") return false;
  return "provider" in value && typeof value.provider === "string" &&
    Object.hasOwn(providers, value.provider) && "path" in value && typeof value.path === "string";
}

export function TaskFolderSettings(_props: { readonly onConnected?: () => void }) {
  const theme = useTheme();
  const [folder, setFolder] = useState<Awaited<ReturnType<typeof currentFolder>>>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const supported = supportsFolderPicker();
  const [suggestions, setSuggestions] = useState<CloudFolder[]>([]);
  const [copied, setCopied] = useState("");

  useEffect(() => {
    if (!__DEV__ || !supported || folder !== null) return;
    const controller = new AbortController();
    void fetch("/_yatma/dev/cloud-folders", {
      headers: { "X-Yatma-Cloud-Folders": "1" },
      signal: controller.signal,
    }).then(async (response) => {
      if (!response.ok) return;
      const data: unknown = await response.json();
      if (!controller.signal.aborted && Array.isArray(data)) {
        setSuggestions(data.filter(isCloudFolder));
      }
    }).catch(() => {
      // Hosted and non-loopback dev sessions still have the manual picker.
    });
    return () => controller.abort();
  }, [folder, supported]);

  useEffect(() => {
    let active = true;
    void currentFolder().then(
      (value) => { if (active) setFolder(value); },
      () => { if (active) setError("Could not read workspace folder settings."); },
    );
    return () => { active = false; };
  }, []);

  if (!__DEV__ && !folder) return null;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
      setFolder(await currentFolder());
    } catch (reason) {
      if (!(reason instanceof Error && reason.name === "AbortError")) {
        setError(reason instanceof Error ? reason.message : "Could not update the workspace folder.");
      }
    } finally {
      setBusy(false);
    }
  }

  function button(label: string, action: () => Promise<void>) {
    return (
      <Pressable
        accessibilityRole="button"
        disabled={busy || folder === undefined}
        onPress={() => void run(action)}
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
          ? `Using ${folder.name} for tasks and projects. Disconnecting leaves the files in place.`
          : "Choose an empty folder for your task and project Markdown. Chat history and settings stay in this browser."}
      </Text>
      {folder === null && (
        <>
          <Text style={{ color: theme.colors.muted }}>
            To sync these files, create an empty Yatma folder inside your desktop sync folder,
            then choose it in the picker. You can use another name or location. Use one writer at a time.
          </Text>
          {suggestions.map(({ provider, path }) => (
            <View key={provider + path} style={{ gap: 4 }}>
              <Text style={{ color: theme.colors.ink, fontWeight: "600" }}>
                {providers[provider].name}
              </Text>
              <Text selectable style={{ color: theme.colors.muted }}>{path}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void navigator.clipboard.writeText(path)
                    .then(() => setCopied(path), () => setError("Select the path text to copy it."));
                }}
              >
                <Text
                  {...focus.label}
                  style={{ color: theme.colors.ink, textDecorationLine: "underline" }}
                >
                  {copied === path ? "Path copied" : "Copy folder path"}
                </Text>
              </Pressable>
            </View>
          ))}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
            {Object.values(providers).map(({ name, guide }) => (
              <Text
                key={name}
                accessibilityRole="link"
                onPress={() => void Linking.openURL(guide)}
                style={{ color: theme.colors.ink, textDecorationLine: "underline" }}
              >
                {name} setup
              </Text>
            ))}
          </View>
        </>
      )}
      {supported ? (
        <>
          {folder && button("Reconnect folder", reconnectFolder)}
          {button(folder ? "Disconnect folder" : "Choose workspace folder", () => changeFolder(!folder))}
        </>
      ) : (
        <Text style={{ color: theme.colors.muted }}>
          Folder selection requires desktop Chrome or Edge on localhost or HTTPS.
        </Text>
      )}
      {error ? <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>{error}</Text> : null}
    </View>
  );
}
