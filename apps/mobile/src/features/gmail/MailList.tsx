import { contactsByEmail, type ProjectId, type ProjectMessage } from "@yatma/core";
import { Link } from "expo-router";
import { useState } from "react";
import { Linking, Text, View } from "react-native";
import { useFoldedState } from "../../state/atoms";
import { useTheme } from "../../theme/theme";
import { stroke } from "../../ui/geometry";
import { contactHref } from "../contacts/shared";
import { Action } from "../today/TodayControls";

/** Show the same cached excerpt on a profile and in project context. Never copy mail into notes. */
export function MailList({
  messages,
  projectId,
}: {
  messages: readonly ProjectMessage[];
  projectId?: ProjectId;
}) {
  const { colors } = useTheme();
  const { contacts } = useFoldedState();
  const [limit, setLimit] = useState(5);
  const [error, setError] = useState("");
  const byEmail = contactsByEmail(contacts.values());
  return (
    <>
      {!!error && (
        <Text role="alert" style={{ color: colors.danger }}>
          {error}
        </Text>
      )}
      {messages.slice(0, limit).map((message) => {
        const person = byEmail.get(message.sender);
        return (
          <View
            key={message.id}
            style={{
              gap: 4,
              borderTopWidth: stroke.divider,
              borderColor: colors.line,
              paddingTop: 12,
            }}
          >
            <Text style={{ color: colors.muted, fontSize: 13 }}>
              {message.sender} · {new Date(message.date).toLocaleDateString()}
            </Text>
            {projectId && person !== null && (
              <Link
                href={
                  person
                    ? contactHref(person.id, projectId)
                    : contactHref("new", projectId, message.id)
                }
                style={{
                  color: colors.pine,
                  fontWeight: "600",
                  lineHeight: 24,
                  paddingVertical: 8,
                }}
              >
                {person?.name ?? "Add sender to contacts"}
              </Link>
            )}
            <Text style={{ color: colors.ink, fontWeight: "600" }}>{message.title}</Text>
            <Text selectable style={{ color: colors.ink, lineHeight: 22 }}>
              {message.excerpt}
            </Text>
            {message.url?.startsWith("https://mail.google.com/") && (
              <Action
                label="Open original email"
                onPress={() =>
                  void Linking.openURL(message.url!).catch(() =>
                    setError("Could not open the email."),
                  )
                }
              />
            )}
          </View>
        );
      })}
      {messages.length > limit && (
        <Action label="Show older email" onPress={() => setLimit(limit + 5)} />
      )}
    </>
  );
}
