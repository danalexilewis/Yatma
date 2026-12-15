import { Equal, Schema } from "effect";
import { ContactId, EventId, ProjectId } from "./ids.ts";
import { CalendarDate, Notes, ProjectEmail, Reason, Title, type Project } from "./schemas.ts";

const profile = {
  name: Title.check(Schema.isPattern(/\S/)),
  emails: Schema.Array(ProjectEmail).check(
    Schema.isMaxLength(10),
    Schema.makeFilter((emails) => new Set(emails).size === emails.length),
  ),
};
const entry = {
  id: EventId,
  projectId: Schema.NullOr(ProjectId),
  text: Notes.check(Schema.isPattern(/\S/)),
};
/** Local wall time. The optional field keeps older, date-only expectations readable. */
export const ReminderTime = Schema.String.check(Schema.isPattern(/^([01]\d|2[0-3]):[0-5]\d$/));
export const isReminderTime = Schema.is(ReminderTime);
export const ContactEntryInput = Schema.Union([
  Schema.Struct({ ...entry, kind: Schema.Literal("note") }),
  Schema.Struct({
    ...entry,
    kind: Schema.Literal("expectation"),
    dueDate: Schema.NullOr(CalendarDate),
    reminderTime: Schema.optionalKey(ReminderTime),
  }).check(Schema.makeFilter(item => !item.reminderTime || !!item.dueDate)),
]);

/** Entries and project links change independently, so adding a note never replaces the other entries. */
export const ContactChange = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("create"), ...profile }),
  Schema.Struct({ kind: Schema.Literal("edit"), ...profile }),
  Schema.Struct({ kind: Schema.Literal("remove") }),
  Schema.Struct({ kind: Schema.Literal("project"), projectId: ProjectId, linked: Schema.Boolean }),
  Schema.Struct({ kind: Schema.Literal("addEntry"), entry: ContactEntryInput }),
  Schema.Struct({ kind: Schema.Literal("editEntry"), entry: ContactEntryInput }),
  Schema.Struct({ kind: Schema.Literal("removeEntry"), entryId: EventId }),
  Schema.Struct({ kind: Schema.Literal("fulfill"), entryId: EventId, fulfilled: Schema.Boolean }),
]);
export type ContactChange = typeof ContactChange.Type;
export const ContactCommand = Schema.Struct({
  type: Schema.Literal("contact.change"),
  contactId: ContactId,
  change: ContactChange,
  reason: Schema.optional(Reason),
});
export type ContactCommand = typeof ContactCommand.Type;

export type ContactEntry = typeof ContactEntryInput.Type & {
  readonly createdAt: string;
  readonly fulfilledAt: string | null;
};
export type Expectation = Extract<ContactEntry, { kind: "expectation" }>;
export type Contact = {
  readonly id: ContactId;
  readonly name: string;
  readonly emails: readonly string[];
  readonly projectIds: readonly ProjectId[];
  readonly entries: readonly ContactEntry[];
};

/** Keep addresses, private notes, unlinking and destructive edits under direct user control. */
export function canAgentChangeContact(change: ContactChange, reason?: string) {
  if (!reason?.trim()) return false;
  switch (change.kind) {
    case "create":
      return change.emails.length === 0;
    case "project":
      return change.linked;
    case "addEntry":
    case "editEntry":
      return change.entry.kind === "expectation" && change.entry.dueDate !== null;
    case "fulfill":
      return change.fulfilled;
    default:
      return false;
  }
}

/** Check against the staged workspace. Only an explicit user change may widen Gmail searches. */
export function contactConflict(
  contacts: ReadonlyMap<ContactId, Contact>,
  projects: ReadonlyMap<ProjectId, Project>,
  { contactId, change }: ContactCommand,
) {
  const contact = contacts.get(contactId);
  if (change.kind === "create" && contact) return "This contact already exists.";
  if (change.kind !== "create" && !contact) return "This contact no longer exists.";
  if (change.kind === "create" || change.kind === "edit") {
    for (const other of contacts.values()) {
      if (other.id === contactId) continue;
      const duplicate = change.emails.find((email) => other.emails.includes(email));
      if (duplicate) return duplicate + " already belongs to " + other.name + ".";
    }
    return;
  }
  if (!contact || change.kind === "remove") return;
  if (change.kind === "project") {
    const project = projects.get(change.projectId);
    if (change.linked && (!project || project.archivedAt)) return "Choose an active project.";
    if (!change.linked && contact.entries.some((item) => item.projectId === change.projectId))
      return "Move or remove this project's notes and expectations before unlinking it.";
    return;
  }
  const id = "entry" in change ? change.entry.id : change.entryId;
  const previous = contact.entries.find((item) => item.id === id);
  if (change.kind === "addEntry" && previous) return "This entry already exists.";
  if (change.kind !== "addEntry" && !previous) return "This entry no longer exists.";
  if (change.kind === "fulfill" && previous?.kind !== "expectation")
    return "Only expectations can be marked received.";
  if ("entry" in change) {
    const { projectId, kind } = change.entry;
    if (previous && previous.kind !== kind) return "Entry type cannot change.";
    if (projectId && projectId !== previous?.projectId) {
      const project = projects.get(projectId);
      if (!project || project.archivedAt || !contact.projectIds.includes(projectId))
        return "Link this contact to an active project first.";
    }
  }
}

/** Use the journal timestamp for both note chronology and receipts, including on replay. */
export function applyContactChange(
  contacts: Map<ContactId, Contact>,
  { contactId, change, at }: { contactId: ContactId; change: ContactChange; at: string },
) {
  const current = contacts.get(contactId);
  if (change.kind === "create") {
    if (current) return false;
    contacts.set(contactId, {
      id: contactId,
      name: change.name,
      emails: change.emails,
      projectIds: [],
      entries: [],
    });
    return true;
  }
  if (!current) return false;
  let next: Contact;
  switch (change.kind) {
    case "remove":
      return contacts.delete(contactId);
    case "edit":
      next = { ...current, name: change.name, emails: change.emails };
      break;
    case "project": {
      if (current.projectIds.includes(change.projectId) === change.linked) return false;
      if (!change.linked && current.entries.some((item) => item.projectId === change.projectId))
        return false;
      const projectIds = change.linked
        ? [...current.projectIds, change.projectId]
        : current.projectIds.filter((id) => id !== change.projectId);
      next = { ...current, projectIds };
      break;
    }
    case "addEntry":
    case "editEntry": {
      const input = change.entry;
      const prior = current.entries.find((item) => item.id === input.id);
      if ((change.kind === "editEntry") !== !!prior || (prior && prior.kind !== input.kind))
        return false;
      const item = {
        ...input,
        createdAt: prior?.createdAt ?? at,
        fulfilledAt: prior?.fulfilledAt ?? null,
      };
      // An offline add racing an unlink must remain visible in the original project.
      const projectIds =
        input.projectId && !current.projectIds.includes(input.projectId)
          ? [...current.projectIds, input.projectId]
          : current.projectIds;
      const entries = prior
        ? current.entries.map((value) => (value === prior ? item : value))
        : [item, ...current.entries];
      next = { ...current, projectIds, entries };
      break;
    }
    case "removeEntry":
      next = { ...current, entries: current.entries.filter((item) => item.id !== change.entryId) };
      break;
    case "fulfill":
      next = {
        ...current,
        entries: current.entries.map((item) =>
          item.id === change.entryId &&
          item.kind === "expectation" &&
          !!item.fulfilledAt !== change.fulfilled
            ? { ...item, fulfilledAt: change.fulfilled ? at : null }
            : item,
        ),
      };
      break;
  }
  if (Equal.equals(current, next)) return false;
  contacts.set(contactId, next);
  return true;
}

/** Never attribute a message to either person if two offline devices claimed the same address. */
export function contactsByEmail(contacts: Iterable<Contact>) {
  const index = new Map<string, Contact | null>();
  for (const contact of contacts)
    for (const email of contact.emails) index.set(email, index.has(email) ? null : contact);
  return index;
}

/** Open commitments, earliest due first. Omit the project to include personal and cross-project work. */
export function waitingFor(contacts: Iterable<Contact>, projectId?: ProjectId) {
  const rows: { contact: Contact; entry: Expectation }[] = [];
  for (const contact of contacts)
    for (const entry of contact.entries)
      if (
        entry.kind === "expectation" &&
        !entry.fulfilledAt &&
        (!projectId || entry.projectId === projectId)
      )
        rows.push({ contact, entry });
  return rows.sort(
    (a, b) =>
      (a.entry.dueDate ?? "9999-99-99").localeCompare(b.entry.dueDate ?? "9999-99-99") ||
      a.entry.createdAt.localeCompare(b.entry.createdAt) ||
      a.entry.id.localeCompare(b.entry.id),
  );
}
