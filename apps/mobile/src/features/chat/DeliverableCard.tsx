import {
  excerptDeliverableBody,
  FILE_DELIVERABLE_EXCERPT,
  type ChatDeliverable,
} from "@yatma/core";
import { useState } from "react";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { copyDeliverableBody, shareDeliverableFile } from "./deliverableActions";
import { parseMessageParts } from "./messageParts";
import { MessagePartView } from "./RefUnfurl";
import { useTheme } from "../../theme/theme";
import { IconButton } from "../../ui/IconButton";
import { radius, stroke } from "../../ui/geometry";

/** Copy or file card under an assistant reply, with a read-only file reader. */
export function DeliverableCard(props: { readonly deliverable: ChatDeliverable }) {
  const theme = useTheme();
  const item = props.deliverable;
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);

  const [failure, setFailure] = useState<string | null>(null);

  async function copy() {
    setFailure(null);
    try {
      await copyDeliverableBody(item.body);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
      setFailure("Could not copy. Check clipboard permission and try again.");
    }
  }

  async function share() {
    if (item.kind !== "file") return;
    setFailure(null);
    try {
      await shareDeliverableFile({ filename: item.filename, body: item.body });
    } catch {
      setFailure(
        Platform.OS === "web"
          ? "Could not download. Use Copy or allow downloads and try again."
          : "Could not share. Use Copy or try sharing again.",
      );
    }
  }

  const errorMessage = failure ? (
    <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
      {failure}
    </Text>
  ) : null;

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.colors.pineSoft, borderColor: theme.colors.line },
      ]}
    >
      <Text style={{ color: theme.colors.ink, fontSize: theme.type.row, fontWeight: "600" }}>
        {item.title}
      </Text>
      {item.kind === "file" ? (
        <Text style={{ color: theme.colors.muted, fontSize: theme.type.meta, marginTop: 2 }}>
          {item.filename}
        </Text>
      ) : null}
      <Text
        style={{
          color: theme.colors.ink,
          fontSize: theme.type.meta,
          lineHeight: 20,
          marginTop: 8,
        }}
      >
        {item.kind === "copy"
          ? item.body
          : excerptDeliverableBody(item.body, FILE_DELIVERABLE_EXCERPT)}
      </Text>
      {!open && errorMessage}
      <View style={styles.actions}>
        {item.kind === "file" ? (
          <>
            <Action label="Open" onPress={() => setOpen(true)} primary />
            <Action
              label={Platform.OS === "web" ? "Download" : "Share"}
              onPress={() => void share()}
            />
            <Action label={copied ? "Copied" : "Copy"} onPress={() => void copy()} />
          </>
        ) : (
          <Action label={copied ? "Copied" : "Copy"} onPress={() => void copy()} primary />
        )}
      </View>
      {item.kind === "file" ? (
        <DeliverableReader
          deliverable={item}
          errorMessage={errorMessage}
          open={open}
          copied={copied}
          onClose={() => setOpen(false)}
          onCopy={() => void copy()}
          onShare={() => void share()}
        />
      ) : null}
    </View>
  );
}

function Action(props: {
  readonly label: string;
  readonly onPress: () => void;
  readonly primary?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      onPress={props.onPress}
      style={[
        styles.action,
        {
          backgroundColor: props.primary ? theme.colors.pine : theme.colors.surface,
          minHeight: theme.touch,
        },
      ]}
    >
      <Text
        style={{
          color: props.primary ? theme.colors.onPine : theme.colors.pine,
          fontWeight: "600",
          fontSize: theme.type.meta,
        }}
      >
        {props.label}
      </Text>
    </Pressable>
  );
}

function DeliverableReader(props: {
  readonly deliverable: Extract<ChatDeliverable, { kind: "file" }>;
  readonly errorMessage: React.ReactNode;
  readonly open: boolean;
  readonly copied: boolean;
  readonly onClose: () => void;
  readonly onCopy: () => void;
  readonly onShare: () => void;
}) {
  const theme = useTheme();
  return (
    <Modal visible={props.open} animationType="slide" onRequestClose={props.onClose}>
      <SafeAreaView style={[styles.reader, { backgroundColor: theme.colors.canvas }]}>
        <View style={styles.readerHeader}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text
              accessibilityRole="header"
              numberOfLines={2}
              style={{ color: theme.colors.ink, fontSize: 22, fontWeight: "700" }}
            >
              {props.deliverable.title}
            </Text>
            <Text
              numberOfLines={1}
              style={{ color: theme.colors.muted, fontSize: theme.type.meta, marginTop: 2 }}
            >
              {props.deliverable.filename}
            </Text>
          </View>
          <IconButton
            name="close-outline"
            accessibilityLabel="Close"
            color={theme.colors.muted}
            onPress={props.onClose}
          />
        </View>
        <ScrollView contentContainerStyle={styles.readerBody}>
          {parseMessageParts(props.deliverable.body).map((part, index) => (
            <MessagePartView key={`${part.kind}-${part.index}-${index}`} part={part} />
          ))}
        </ScrollView>
        {props.errorMessage}
        <View style={[styles.actions, { paddingHorizontal: 16, paddingBottom: 24 }]}>
          <Action label={Platform.OS === "web" ? "Download" : "Share"} onPress={props.onShare} />
          <Action label={props.copied ? "Copied" : "Copy"} onPress={props.onCopy} primary />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.card,
    borderWidth: stroke.outline,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 6,
    marginBottom: 4,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },
  action: {
    alignSelf: "flex-start",
    borderRadius: radius.control,
    paddingHorizontal: 14,
    justifyContent: "center",
  },
  reader: { flex: 1, paddingTop: 16 },
  readerHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
  },
  readerBody: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 32, gap: 8 },
});
