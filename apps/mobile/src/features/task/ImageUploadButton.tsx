import { IMAGE_MAX_BYTES } from "@yatma/contracts/images";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useRef, useState } from "react";
import { Pressable, Text } from "react-native";

import { focus } from "../../ui/focus";
import { useAppStore } from "../../state/atoms";
import { useSyncStatus } from "../../state/syncStatusAtom";
import { getSyncEngine } from "../../sync/engine";
import { uploadStoredImage } from "../../sync/imageClient";
import { useTheme } from "../../theme/theme";

/** Pick an image, upload privately, and attach only after the server confirms storage. */
export function ImageUploadButton(props: {
  readonly entityId: string;
  readonly onUploaded: (url: string) => Promise<void>;
}) {
  const theme = useTheme();
  const { state } = useAppStore();
  const connected = useSyncStatus() === "connected";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const identity = `${state.accountId ?? "anonymous"}:${props.entityId}`;
  const identityRef = useRef(identity);
  identityRef.current = identity;
  useEffect(() => {
    identityRef.current = identity;
    setBusy(false);
    setError(null);
    return () => { identityRef.current = "unmounted"; };
  }, [identity]);

  if (!connected || !getSyncEngine()) return null;

  async function chooseImage() {
    const engine = getSyncEngine();
    if (busy || !engine) return;
    const started = identity;
    setBusy(true);
    setError(null);
    try {
      await engine.client.getImageSettings();
      if (identityRef.current !== started || getSyncEngine() !== engine) return;
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        quality: 0.8,
        base64: true,
      });
      if (result.canceled || identityRef.current !== started) return;
      const asset = result.assets[0];
      if (!asset) return;

      let bytes: Uint8Array;
      if (asset.base64) bytes = Uint8Array.from(atob(asset.base64), (char) => char.charCodeAt(0));
      else if (asset.file) bytes = new Uint8Array(await asset.file.arrayBuffer());
      else throw new Error("The selected image could not be read.");
      const contentType =
        bytes[0] === 255 && bytes[1] === 216
          ? "image/jpeg"
          : bytes[0] === 137 && bytes[1] === 80
            ? "image/png"
            : new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP"
              ? "image/webp"
              : null;
      if (!contentType) throw new Error("Choose a JPEG, PNG, or WebP image.");
      if (bytes.length > IMAGE_MAX_BYTES) throw new Error("Choose an image smaller than 2 MB.");
      if (identityRef.current !== started || getSyncEngine() !== engine) return;
      const url = await uploadStoredImage(bytes, contentType);
      if (identityRef.current !== started || getSyncEngine() !== engine) return;
      await props.onUploaded(url);
    } catch (failure) {
      if (identityRef.current === started)
        setError(failure instanceof Error ? failure.message : "Could not upload image.");
    } finally {
      if (identityRef.current === started) setBusy(false);
    }
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => void chooseImage()}
        style={{ minHeight: 44, justifyContent: "center" }}
      >
        <Text {...focus.label} style={{ color: theme.colors.pine, fontWeight: "600" }}>
          {busy ? "Uploading…" : "Upload image"}
        </Text>
      </Pressable>
      {error ? (
        <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
          {error}
        </Text>
      ) : null}
    </>
  );
}
