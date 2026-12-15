import { useEffect, useState } from "react";
import { Text, View } from "react-native";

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
          : "Connect your Cloudflare workspace in Account to upload private images."}
      </Text>
      <Text style={{ color: theme.colors.muted }}>
        Uploads go to your private R2 bucket. Built-in covers and linked images work without it.
      </Text>
    </View>
  );
}
