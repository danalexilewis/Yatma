import {
  generateEventId,
  isCalendarDate,
  isReminderTime,
  localCalendarDate,
  waitingFor,
  type Contact,
  type ContactEntry,
  type ProjectId,
} from "@yatma/core";
import { useState } from "react";
import { Text, View } from "react-native";
import { useFoldedState } from "../../state/atoms";
import { useTheme } from "../../theme/theme";
import { IconButton, ProjectPicker } from "../../ui";
import { stroke } from "../../ui/geometry";
import { Action } from "../today/TodayControls";
import { ContactField, expectationDate, styles, useContactWriter } from "./shared";

type Scope = { contact: Contact; projectId?: ProjectId };

export type EntryDraft = { kind: ContactEntry["kind"]; item?: ContactEntry };

export function ContactEntries({
  contact,
  projectId,
  edit,
}: Scope & { edit: (draft: EntryDraft) => void }) {
  const { colors } = useTheme();
  const { projects } = useFoldedState();
  const entries = contact.entries.filter((item) => !projectId || projectId === item.projectId);
  const notes = entries.filter((item) => item.kind === "note");
  const received = entries.filter((item) => item.fulfilledAt);
  const open = waitingFor([contact], projectId).map(({ entry }) => entry);
  const archived = projectId && projects.get(projectId)?.archivedAt;
  return (
    <>
      {(["expectation", "note"] as const).map((kind) => {
        const waiting = kind === "expectation";
        const list = waiting ? open : notes;
        return (
          <View key={kind} style={{ gap: 8 }}>
            <View style={styles.row}>
              <Text role="heading" style={[styles.heading, { color: colors.ink }]}>
                {waiting ? "Waiting for" : "Notes"}
              </Text>
              {!archived && (
                <Action label={"Add " + kind} selected={waiting} onPress={() => edit({ kind })} />
              )}
            </View>
            {!list.length && (
              <Text style={{ color: colors.muted }}>
                {waiting ? "Nothing outstanding." : "No notes yet."}
              </Text>
            )}
            {list.map((item) => (
              <EntryRow
                key={item.id}
                contact={contact}
                item={item}
                edit={() => edit({ kind: item.kind, item })}
              />
            ))}
          </View>
        );
      })}
      {!!received.length && (
        <View style={{ gap: 8 }}>
          <Text role="heading" style={{ fontSize: 19, fontWeight: "600", color: colors.ink }}>
            Received
          </Text>
          {received.map((item) => (
            <EntryRow
              key={item.id}
              contact={contact}
              item={item}
              edit={() => edit({ kind: item.kind, item })}
            />
          ))}
        </View>
      )}
    </>
  );
}

function EntryRow({
  contact,
  item,
  edit,
}: {
  contact: Contact;
  item: ContactEntry;
  edit: () => void;
}) {
  const { colors } = useTheme();
  const { projects } = useFoldedState();
  const { busy, save, error } = useContactWriter();
  const today = localCalendarDate(new Date());
  const date =
    item.kind === "note"
      ? new Date(item.createdAt).toLocaleDateString()
      : expectationDate(item, today);
  const project = item.projectId ? projects.get(item.projectId)?.title : null;
  const overdue =
    item.kind === "expectation" && !item.fulfilledAt && item.dueDate && item.dueDate < today;
  return (
    <View style={{ borderTopWidth: stroke.divider, borderColor: colors.line, paddingTop: 8 }}>
      <View style={styles.row}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text selectable style={{ color: colors.ink, fontSize: 16, lineHeight: 23 }}>
            {item.text}
          </Text>
          <Text style={{ color: overdue ? colors.danger : colors.muted, fontSize: 13 }}>
            {[project, date].filter(Boolean).join(" · ")}
          </Text>
        </View>
        <IconButton
          name="create-outline"
          accessibilityLabel={"Edit " + item.kind}
          disabled={busy}
          onPress={edit}
        />
      </View>
      {item.kind === "expectation" && (
        <View style={styles.row}>
          <Action
            label={item.fulfilledAt ? "Reopen" : "Mark received"}
            disabled={busy}
            onPress={() =>
              void save(
                contact.id,
                [{ kind: "fulfill", entryId: item.id, fulfilled: !item.fulfilledAt }],
                contact,
              )
            }
          />
        </View>
      )}
      {!!error && (
        <Text role="alert" style={{ color: colors.danger }}>
          {error}
        </Text>
      )}
    </View>
  );
}

export function EntryEditor(
  props: Scope & EntryDraft & { close: (savedProject?: ProjectId | null) => void },
) {
  const { colors } = useTheme();
  const { projects } = useFoldedState();
  const { busy, save, error, setError } = useContactWriter();
  const [original] = useState(props.contact);
  const [text, setText] = useState(props.item?.text ?? "");
  const [time, setTime] = useState(
    props.item?.kind === "expectation" ? (props.item.reminderTime ?? "") : "",
  );
  const [date, setDate] = useState(
    props.item?.kind === "expectation" ? (props.item.dueDate ?? "") : "",
  );
  const [projectId, setProjectId] = useState(
    props.item ? props.item.projectId : (props.projectId ?? null),
  );
  const [removing, setRemoving] = useState(false);
  const options = [...projects.values()].filter(
    (project) =>
      original.projectIds.includes(project.id) &&
      (!project.archivedAt || project.id === props.item?.projectId),
  );
  const waiting = props.kind === "expectation";

  async function submit() {
    if (!text.trim())
      return setError("Enter " + (waiting ? "what you’re waiting for." : "a note."));
    if (date.trim() && !isCalendarDate(date.trim()))
      return setError("Use a valid date in YYYY-MM-DD format.");
    if (time && (!date.trim() || !isReminderTime(time)))
      return setError("Enter a due date and a local time in 24-hour HH:MM format.");
    const base = { id: props.item?.id ?? generateEventId(), text: text.trim(), projectId };
    const entry = waiting
      ? { ...base, kind: "expectation" as const, dueDate: date.trim() || null, ...(time ? { reminderTime: time } : {}) }
      : { ...base, kind: "note" as const };
    if (await save(original.id, [{ kind: props.item ? "editEntry" : "addEntry", entry }], original))
      props.close(projectId);
  }

  return (
    <View style={{ gap: 12 }}>
      <ContactField
        label={waiting ? "What are you waiting for?" : "Note"}
        value={text}
        editable={!busy}
        multiline
        maxLength={2000}
        onChangeText={setText}
      />
      {waiting && (
        <ContactField
          label="Due date (optional)"
          placeholder="YYYY-MM-DD"
          value={date}
          onChangeText={setDate}
          maxLength={10}
          editable={!busy}
        />
      )}
      {waiting && (!!date || !!time) && (
        <ContactField
          label="Reminder time (optional)"
          placeholder="HH:MM"
          value={time}
          onChangeText={setTime}
          maxLength={5}
          editable={!busy}
        />
      )}
      {!!options.length && (
        <ProjectPicker
          projects={options}
          value={projectId}
          onChange={setProjectId}
          disabled={busy}
        />
      )}
      {!!error && (
        <Text role="alert" style={{ color: colors.danger }}>
          {error}
        </Text>
      )}
      {props.item && removing ? (
        <View style={styles.actions}>
          <Action label="Keep" disabled={busy} onPress={() => setRemoving(false)} />
          <Action
            label="Confirm removal"
            disabled={busy}
            onPress={async () => {
              if (
                props.item &&
                (await save(
                  original.id,
                  [{ kind: "removeEntry", entryId: props.item.id }],
                  original,
                ))
              )
                props.close();
            }}
          />
        </View>
      ) : (
        <View style={styles.actions}>
          <Action
            label={"Save " + props.kind}
            selected
            disabled={busy}
            onPress={() => void submit()}
          />
          <Action label="Cancel" disabled={busy} onPress={() => props.close()} />
          {props.item && (
            <Action
              label={"Remove " + props.kind}
              disabled={busy}
              onPress={() => setRemoving(true)}
            />
          )}
        </View>
      )}
    </View>
  );
}
