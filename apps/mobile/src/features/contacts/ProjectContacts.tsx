import type { Project } from "@yatma/core";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { useFoldedState } from "../../state/atoms";
import { useTheme } from "../../theme/theme";
import { Action } from "../today/TodayControls";
import {
  ContactField,
  ContactRow,
  contactHref,
  matchesContact,
  styles,
  useContactWriter,
} from "./shared";

/** Reuse an existing person from another project or start a linked profile. */
export function ProjectContacts({ project }: { project: Project }) {
  const { colors } = useTheme();
  const { contacts } = useFoldedState();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [limit, setLimit] = useState(5);
  const [query, setQuery] = useState("");
  const { busy, error, save, setError } = useContactWriter();
  const people = [...contacts.values()].sort((a, b) => a.name.localeCompare(b.name));
  const linked = people.filter((person) => person.projectIds.includes(project.id));
  const others = people.filter(
    (person) => !person.projectIds.includes(project.id) && matchesContact(person, query),
  );
  return (
    <View style={{ marginTop: 24, gap: 8 }}>
      <View style={styles.row}>
        <Text role="heading" style={[styles.heading, { color: colors.ink }]}>
          Contacts
        </Text>
        {!project.archivedAt && (
          <Action
            label={adding ? "Cancel" : "Add contact"}
            disabled={busy}
            onPress={() => {
              setQuery("");
              setLimit(5);
              setError("");
              setAdding(!adding);
            }}
          />
        )}
      </View>
      {adding && !project.archivedAt ? (
        <View style={{ gap: 8 }}>
          {people.length > linked.length && (
            <ContactField
              label="Link an existing contact"
              value={query}
              onChangeText={setQuery}
              placeholder="Name or email"
            />
          )}
          {others.slice(0, limit).map((person) => (
            <View key={person.id} style={styles.row}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: colors.ink, fontSize: 16 }}>{person.name}</Text>
                {!!person.emails.length && (
                  <Text numberOfLines={1} style={{ color: colors.muted }}>
                    {person.emails[0]}
                  </Text>
                )}
              </View>
              <Action
                label="Link"
                accessibilityLabel={"Link " + person.name}
                disabled={busy}
                onPress={async () => {
                  if (
                    await save(person.id, [
                      { kind: "project", projectId: project.id, linked: true },
                    ])
                  )
                    setAdding(false);
                }}
              />
            </View>
          ))}
          {others.length > limit && (
            <Action label="Show more contacts" onPress={() => setLimit(limit + 10)} />
          )}
          {!!query.trim() && !others.length && (
            <Text style={{ color: colors.muted }}>No other matching contacts.</Text>
          )}
          {!!error && (
            <Text role="alert" style={{ color: colors.danger }}>
              {error}
            </Text>
          )}
          <Action
            label="New contact"
            selected
            onPress={() => {
              setAdding(false);
              router.push(contactHref("new", project.id));
            }}
          />
        </View>
      ) : (
        !linked.length && <Text style={{ color: colors.muted }}>No contacts linked.</Text>
      )}
      {linked.map((contact) => (
        <ContactRow key={contact.id} projectId={project.id} contact={contact} />
      ))}
    </View>
  );
}
