import { useEffect, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";

import { useSyncStatus } from "../../state/syncStatusAtom";
import { getSyncEngine } from "../../sync/engine";
import { useTheme } from "../../theme/theme";

/** Explain owner-managed Cloudflare storage without collecting infrastructure credentials. */
export function ImageStorageSettingsPanel() {
  const theme = useTheme();
  const connection = useSyncStatus();
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    let active = true;
    setAvailable(false);
    void getSyncEngine()
      ?.client.getImageSettings()
      .then(() => {
        if (active) setAvailable(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [connection]);
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: theme.colors.ink }}>
        {available
          ? "Private image uploads are connected. JPEG, PNG, or WebP; up to 2 MB each."
          : "Connect your Yatma server to use private image uploads."}
      </Text>
      <Text style={{ color: theme.colors.muted }}>
        When setting up your own Yatma, create a Cloudflare account and enable R2 Object Storage.
        Deploy Yatma into that account to create its private image bucket and Durable Object.
        Cloudflare includes a free usage allowance; usage above it may be billed. Built-in covers,
        link images, and Gravatar do not need an upload bucket.
      </Text>
      <Pressable
        accessibilityRole="link"
        onPress={() => void Linking.openURL("https://developers.cloudflare.com/r2/get-started/")}
        style={{ minHeight: 44, justifyContent: "center" }}
      >
        <Text style={{ color: theme.colors.pine, fontWeight: "600" }}>Cloudflare R2 setup</Text>
      </Pressable>
    </View>
  );
}
