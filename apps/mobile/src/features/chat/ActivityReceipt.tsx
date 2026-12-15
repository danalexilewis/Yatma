import { Ionicons } from "@expo/vector-icons";
import { useState, type ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { focus } from "../../ui/focus";
import { ModalBackdrop } from "../../ui/ModalBackdrop";
import { useTheme } from "../../theme/theme";
import { radius } from "../../ui/geometry";

/** A saved activity's totals stay in the thread. Only the dialog renders task details. */
export function ActivityReceipt(props: {
  readonly title: string;
  readonly at?: string;
  readonly metrics: readonly (readonly [string, number])[];
  readonly children?: ReactNode;
}) {
  const { colors, type } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const [open, setOpen] = useState(false);
  const [width, setWidth] = useState(0);
  const heading = { color: colors.ink, fontSize: type.row, fontWeight: "700" as const };
  const action = { color: colors.pine, fontWeight: "600" as const };
  function close() {
    setOpen(false);
  }
  const timestamp = props.at
    ? new Date(props.at).toLocaleString([], {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : null;
  const summary = props.metrics
    .slice(0, 2)
    .map(
      ([label, count]) =>
        `${count} ${label === "Tasks" && count === 1 ? "task" : label.toLowerCase()}`,
    )
    .join(" · ");
  const time = timestamp ? (
    <Text style={{ color: colors.muted, fontSize: 11 }}>{timestamp}</Text>
  ) : null;
  return (
    <View
      style={[styles.panel, { borderColor: colors.line }]}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      <Pressable
        accessibilityRole="button"
        {...focus.inset}
        accessibilityState={{ expanded }}
        aria-expanded={expanded}
        accessibilityLabel={`${props.title} summary, ${summary}`}
        onPress={() => setExpanded(!expanded)}
        style={({ pressed }) => [
          styles.header,
          styles.toggle,
          { backgroundColor: pressed || expanded ? colors.wash : "transparent" },
        ]}
      >
        <Text
          numberOfLines={1}
          style={{ color: colors.ink, fontSize: 14, fontWeight: "500", flexShrink: 1 }}
        >
          {props.title}
        </Text>
        {width >= 500 ? time : null}
        <Text
          numberOfLines={1}
          style={{
            marginLeft: "auto",
            color: colors.muted,
            fontSize: type.meta,
            fontVariant: ["tabular-nums"],
          }}
        >
          {summary}
        </Text>
        <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={15} color={colors.muted} />
      </Pressable>
      {expanded ? (
        <View style={{ backgroundColor: colors.surface, paddingHorizontal: 12 }}>
          <View style={styles.metrics}>
            {props.metrics.map(([label, value], index) => (
              <View
                key={label}
                style={[
                  styles.metric,
                  width < 420 && { flexBasis: "50%" },
                  { borderColor: colors.line },
                  index % (width < 420 ? 2 : props.metrics.length) !== 0 && styles.divider,
                ]}
              >
                <Text style={[styles.number, { color: colors.ink }]}>{value}</Text>
                <Text style={{ color: colors.muted, fontSize: type.meta }}>{label}</Text>
              </View>
            ))}
          </View>
          {props.children || (width < 500 && time) ? (
            <View
              style={[
                styles.header,
                { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
              ]}
            >
              {width < 500 ? time : null}
              {props.children ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Task list for ${props.title}`}
                  style={[styles.action, { marginLeft: "auto" }]}
                  onPress={() => setOpen(true)}
                >
                  <Text style={{ color: colors.pine, fontSize: type.meta }}>Task list</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}
      {open ? (
        <Modal transparent visible onRequestClose={close}>
          <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
            <ModalBackdrop onPress={close} />
            <View
              accessibilityViewIsModal
              style={[styles.dialog, { backgroundColor: colors.surface }]}
            >
              <View style={styles.header}>
                <Text accessibilityRole="header" style={[heading, { flex: 1 }]}>
                  {props.title} · Task list
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close task list"
                  style={styles.action}
                  onPress={close}
                >
                  <Text style={action}>Close</Text>
                </Pressable>
              </View>
              <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingBottom: 12 }}>
                {props.children}
              </ScrollView>
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    width: "100%",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.control,
    overflow: "hidden",
  },
  header: { flexDirection: "row", alignItems: "center", minHeight: 44, gap: 12 },
  toggle: { paddingHorizontal: 10, gap: 8 },
  action: { minHeight: 44, justifyContent: "center" },
  metrics: { flexDirection: "row", flexWrap: "wrap", rowGap: 12, paddingVertical: 14 },
  metric: { gap: 2, flexGrow: 1, flexBasis: 0 },
  divider: { borderLeftWidth: StyleSheet.hairlineWidth, paddingLeft: 12 },
  number: { fontSize: 22, fontWeight: "600", fontVariant: ["tabular-nums"] },
  backdrop: { flex: 1, alignItems: "center", justifyContent: "center", padding: 16 },
  dialog: {
    width: "100%",
    maxWidth: 560,
    maxHeight: "85%",
    paddingHorizontal: 18,
    paddingTop: 8,
    borderRadius: radius.overlay,
  },
});
