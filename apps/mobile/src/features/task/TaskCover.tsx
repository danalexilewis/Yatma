import {
  COVER_PALETTE,
  coverInitials,
  coverPaletteIndex,
  resolveTaskCover,
  parseOpenGraphImage,
  type CoverProject,
  type CoverSubject,
} from "@yatma/core";
import * as Crypto from "expo-crypto";
import { useEffect, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";

import { imageSession, isStoredImageUrl, readStoredImage } from "../../sync/imageClient";
import { useSyncStatus } from "../../state/syncStatusAtom";
import { radius } from "../../ui/geometry";

/** Square cover: uploaded image, site/Open Graph icon, Gravatar, project image, or initials. */
export function TaskCover(props: {
  readonly task: CoverSubject;
  readonly project?: CoverProject | null;
  readonly size?: number;
}) {
  const connection = useSyncStatus();
  const size = props.size ?? 32;
  const source = resolveTaskCover({ task: props.task, project: props.project });
  const email = source.kind === "gravatar" ? source.email : "";
  const pageUrl = source.kind === "openGraph" ? source.pageUrl : "";
  const [remote, setRemote] = useState<{ key: string; uri: string } | null>(null);
  const [failedUris, setFailedUris] = useState<readonly string[]>([]);
  const remoteKey = email || pageUrl;

  useEffect(() => {
    if (!remoteKey) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8_000);
    let active = true;

    async function resolveRemoteImage() {
      try {
        if (email) {
          const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, email);
          if (active)
            setRemote({
              key: remoteKey,
              uri: `https://www.gravatar.com/avatar/${hash}?d=404&s=128`,
            });
          return;
        }
        const response = await fetch(pageUrl, {
          signal: controller.signal,
          credentials: "omit",
          headers: { Accept: "text/html" },
        });
        if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) return;
        const html = await response.text();
        const image = parseOpenGraphImage(html.slice(0, 262_144), pageUrl);
        if (active && image?.startsWith("https://")) setRemote({ key: remoteKey, uri: image });
      } catch {
        // Offline, CORS and unavailable sites retain the icon or generated cover.
      } finally {
        clearTimeout(timeout);
      }
    }
    void resolveRemoteImage();
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timeout);
    };
  }, [email, pageUrl, remoteKey]);

  const primaryUri =
    source.kind === "upload" || source.kind === "project"
      ? source.uri
      : remote?.key === remoteKey
        ? remote.uri
        : null;
  const siteUri = source.kind === "openGraph" ? source.uri : null;
  const uri = [primaryUri, siteUri, props.project?.imageUrl].find(
    (candidate): candidate is string => Boolean(candidate && !failedUris.includes(candidate)),
  );

  const session = imageSession();
  const [stored, setStored] = useState<{ key: string; data: string; session: unknown } | null>(
    null,
  );
  const privateUri = uri && isStoredImageUrl(uri) ? uri : null;
  useEffect(() => {
    if (!privateUri) return;
    let active = true;
    void readStoredImage(privateUri)
      .then((data) => {
        if (active) setStored({ key: privateUri, data, session });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [privateUri, connection, session]);
  const displayUri = privateUri
    ? stored?.key === privateUri && stored.session === session && session !== null
      ? stored.data
      : null
    : uri;

  if (displayUri) {
    return (
      <Image
        key={uri}
        accessibilityIgnoresInvertColors
        source={{ uri: displayUri }}
        onError={() => {
          if (uri) setFailedUris((previous) => [...previous, uri]);
        }}
        style={{ width: size, height: size, borderRadius: radius.tile }}
      />
    );
  }

  const seed = source.kind === "placeholder" ? source.seed : props.task.id;
  const initials =
    source.kind === "placeholder" ? source.initials : coverInitials(props.task.title);
  const backgroundColor = COVER_PALETTE[coverPaletteIndex(seed)] ?? COVER_PALETTE[0];
  return (
    <View
      style={[
        styles.placeholder,
        {
          width: size,
          height: size,
          borderRadius: radius.tile,
          backgroundColor,
        },
      ]}
    >
      <Text style={{ color: "#F4F5F7", fontWeight: "700", fontSize: Math.max(10, size * 0.36) }}>
        {initials}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
});
