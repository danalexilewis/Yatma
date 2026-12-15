import { localCalendarDate, waitingFor } from "@yatma/core";
import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { useFoldedState } from "../../state/atoms";
import { useTheme } from "../../theme/theme";
import { EmptyState, Row, Screen, ScreenHeader, SegmentedControl } from "../../ui";
import { Action } from "../today/TodayControls";
import {
  ContactField,
  ContactRow,
  contactHref,
  matchesContact,
  expectationDate,
  styles,
} from "./shared";

/** Surface due commitments on Home without admitting them to task planning. */
export function DueExpectations({ today }: { today: string }) {
  const { contacts, projects } = useFoldedState();
  const { colors } = useTheme();
  const due = waitingFor(contacts.values()).filter(
    ({ entry }) =>
      entry.dueDate &&
      entry.dueDate <= today &&
      !(entry.projectId && projects.get(entry.projectId)?.archivedAt),
  );
  if (!due.length) return null;
  return (
    <View style={{ gap: 4 }}>
      <Link
        href="/contacts?view=waiting"
        style={{ color: colors.pine, fontWeight: "600", fontSize: 16, lineHeight: 24 }}
      >
        Waiting for · {due.length} due
      </Link>
      {due.slice(0, 3).map(({ contact, entry }) => (
        <Link
          key={entry.id}
          href={contactHref(contact.id, entry.projectId ?? undefined)}
          numberOfLines={2}
          style={{ color: colors.ink, lineHeight: 22, paddingVertical: 6 }}
        >
          {contact.name} · {entry.text}
        </Link>
      ))}
    </View>
  );
}

export function ContactsScreen() {
  const { contacts, projects } = useFoldedState();
  const { colors, space } = useTheme();
  const router = useRouter();
  const { view } = useLocalSearchParams<{ view?: string }>();
  const [query, setQuery] = useState("");
  const people = [...contacts.values()]
    .filter((person) => matchesContact(person, query))
    .sort((a, b) => a.name.localeCompare(b.name));
  const waiting = waitingFor(people);
  const today = localCalendarDate(new Date());
  const add = () => router.push(contactHref("new"));
  return (
    <Screen scroll contentStyle={styles.body}>
      <ScreenHeader
        backToMore
        title="Contacts"
        trailing={<Action label="New contact" selected onPress={add} />}
      />
      <SegmentedControl
        segments={[
          { key: "people", label: "People" },
          { key: "waiting", label: "Waiting for · " + waiting.length },
        ]}
        value={view === "waiting" ? "waiting" : "people"}
        onChange={(view) => router.setParams({ view })}
      />
      <View style={{ paddingHorizontal: space.screenX }}>
        {contacts.size > 0 && (
          <ContactField
            label="Find a contact"
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="Name or email"
          />
        )}
        {!contacts.size ? (
          <EmptyState message="Add someone to keep notes and track what you’re waiting for across projects." />
        ) : !people.length ? (
          <EmptyState message="No matching contacts." />
        ) : view !== "waiting" ? (
          people.map((contact) => <ContactRow key={contact.id} contact={contact} />)
        ) : waiting.length ? (
          waiting.map(({ contact, entry }) => {
            const project = entry.projectId && projects.get(entry.projectId);
            return (
              <Row
                key={entry.id}
                title={entry.text}
                subtitle={[contact.name, project?.title, expectationDate(entry, today)]
                  .filter(Boolean)
                  .join(" · ")}
                tickColor={entry.dueDate && entry.dueDate < today ? colors.danger : colors.pine}
                onPress={() => router.push(contactHref(contact.id, entry.projectId ?? undefined))}
                style={{ paddingHorizontal: 0 }}
              />
            );
          })
        ) : (
          <EmptyState message="Nothing outstanding. Open a contact to add an expectation." />
        )}
      </View>
    </Screen>
  );
}
