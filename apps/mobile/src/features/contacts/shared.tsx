import {
  type Contact,
  type ContactChange,
  type ContactId,
  type ProjectId,
  type Expectation,
  waitingFor,
} from "@yatma/core";
import { Equal } from "effect";
import { Link } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { useAppStore } from "../../state/atoms";
import { useTheme } from "../../theme/theme";
import { radius, stroke } from "../../ui/geometry";

export function expectationDate(entry: Expectation, today: string) {
  if (entry.fulfilledAt) return "Received " + new Date(entry.fulfilledAt).toLocaleDateString();
  if (!entry.dueDate) return "Waiting since " + new Date(entry.createdAt).toLocaleDateString();
  const time = entry.reminderTime ? " · " + entry.reminderTime : "";
  if (entry.dueDate === today) return "Due today" + time;
  return (
    (entry.dueDate < today ? "Overdue · " : "Due ") +
    new Date(entry.dueDate + "T12:00:00Z").toLocaleDateString(undefined, { timeZone: "UTC" }) + time
  );
}

export function useContactWriter() {
  const store = useAppStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(id: ContactId, changes: ContactChange[], baseline?: Contact) {
    if (busy) return false;
    setBusy(true);
    setError("");
    try {
      await store.executeCurrentLocalCommands((state) => {
        if (baseline && !Equal.equals(state.contacts.get(id), baseline))
          throw Error(
            "This contact changed elsewhere. Reopen the contact to review the latest changes.",
          );
        return changes.map((change) => ({ type: "contact.change", contactId: id, change }));
      });
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save. Try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, setError, save };
}

export function ContactField({ label, ...input }: TextInputProps & { label: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: colors.ink, fontWeight: "500" }}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        style={{
          padding: 12,
          minHeight: input.multiline ? 88 : 48,
          textAlignVertical: input.multiline ? "top" : "center",
          color: colors.ink,
          fontSize: 16,
          borderRadius: radius.control,
          borderColor: colors.inputBorder,
          borderWidth: stroke.outline,
          backgroundColor: colors.surface,
        }}
        {...input}
      />
    </View>
  );
}

export function contactHref(id: ContactId | "new", projectId?: ProjectId, messageId?: string) {
  return {
    pathname: "/contact/[id]",
    params: { id, ...(projectId ? { projectId } : {}), ...(messageId ? { messageId } : {}) },
  } as const;
}

export function ContactRow({ contact, projectId }: { contact: Contact; projectId?: ProjectId }) {
  const { colors } = useTheme();
  const open = waitingFor([contact], projectId);
  const summary = projectId ? open[0]?.entry.text : contact.emails[0];
  const initials = contact.name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join("")
    .toUpperCase();
  return (
    <Link href={contactHref(contact.id, projectId)} asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={"Open contact " + contact.name}
        style={({ pressed }) => [
          styles.row,
          {
            gap: 12,
            paddingVertical: 12,
            borderBottomWidth: stroke.divider,
            borderColor: colors.line,
            backgroundColor: pressed ? colors.wash : "transparent",
          },
        ]}
      >
        <View
          style={{
            backgroundColor: colors.pineSoft,
            width: 40,
            height: 40,
            borderRadius: radius.round,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: colors.pine, fontWeight: "600" }}>{initials}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <Text numberOfLines={1} style={{ color: colors.ink, fontWeight: "600", fontSize: 16 }}>
            {contact.name}
          </Text>
          {!!summary && (
            <Text numberOfLines={1} style={{ color: colors.muted }}>
              {summary}
            </Text>
          )}
        </View>
        {!!open.length && (
          <Text style={{ color: colors.pine, fontWeight: "500" }}>{open.length} waiting</Text>
        )}
      </Pressable>
    </Link>
  );
}

export function matchesContact(contact: Contact, query: string) {
  return [contact.name, ...contact.emails].some((value) =>
    value.toLowerCase().includes(query.trim().toLowerCase()),
  );
}

export const styles = StyleSheet.create({
  body: {
    width: "100%",
    maxWidth: 736,
    alignSelf: "center",
    gap: 16,
    paddingTop: 16,
    paddingBottom: 48,
  },
  row: { flexDirection: "row", alignItems: "center" },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4 },
  heading: { fontSize: 19, fontWeight: "600", flex: 1 },
});
