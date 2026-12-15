import { Result } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { planBatch, stampBatch, type BatchCommand } from "./batch.ts";
import {
  contactsByEmail,
  waitingFor,
  type ContactChange,
  type ContactCommand,
} from "./contacts.ts";
import { foldEvents, foldEventLines } from "./fold.ts";
import { ChatId, ContactId, DeviceId, generateEventId, ProjectId } from "./ids.ts";
import { activeMailRules, projectMail } from "./projectMail.ts";
import { supportsSyncEvents } from "./rpc.ts";

const actor = { kind: "user" as const, deviceId: DeviceId.make("test") };
const now = "2026-12-15T12:00:00.000Z";
const id = ContactId.make("ct_00000001");
const other = ContactId.make("ct_00000002");
const garden = ProjectId.make("p_00000001");
const house = ProjectId.make("p_00000002");
const profile = { name: "Sam", emails: ["sam@example.com", "sam+garden@example.com"] };
const create = { kind: "create", ...profile } as const;
const note = {
  kind: "note",
  text: "Prefers morning calls",
  projectId: garden,
  id: generateEventId(),
} as const;
const quote = {
  kind: "expectation",
  text: "Fence quote",
  projectId: garden,
  id: generateEventId(),
  dueDate: "2026-12-20",
} as const;

function change(change: ContactChange, contactId = id): ContactCommand {
  return { type: "contact.change", contactId, change };
}
function commit(commands: BatchCommand[], state = foldEvents([])) {
  const { drafts } = Result.getOrThrow(planBatch(state, commands, { actor, now }));
  const events = Result.getOrThrow(
    stampBatch(drafts, {
      now,
      observedMaxAt: state.events.at(-1)?.at ?? null,
      eventIds: drafts.map(() => generateEventId()),
    }),
  );
  const reloaded = foldEventLines(
    [...state.events, ...events].reverse().map((event) => JSON.stringify(event)),
  );
  expect(reloaded.skippedLines).toBe(0);
  return reloaded;
}
function setup() {
  return commit([
    { type: "project.create", projectId: garden, input: { title: "Garden" } },
    { type: "project.create", projectId: house, input: { title: "House" } },
    change(create),
    change({ kind: "project", projectId: garden, linked: true }),
    change({ kind: "project", projectId: house, linked: true }),
    change({ kind: "addEntry", entry: note }),
    change({ kind: "addEntry", entry: quote }),
  ]);
}

describe("contacts", () => {
  it("shares identity but scopes notes and waiting independently, without changing the user's workload", () => {
    const keys = {
      ...quote,
      projectId: house,
      id: generateEventId(),
      dueDate: "2026-12-16",
      text: "Return keys",
    };
    const personal = {
      ...quote,
      projectId: null,
      id: generateEventId(),
      dueDate: null,
      text: "Book recommendation",
    };
    const state = commit(
      [change({ kind: "addEntry", entry: personal }), change({ kind: "addEntry", entry: keys })],
      setup(),
    );
    expect(state.contacts.size).toBe(1);
    expect(state.contacts.get(id)?.projectIds).toEqual([garden, house]);
    expect(state.contacts.get(id)?.entries.at(-1)).toMatchObject(note);
    expect(waitingFor(state.contacts.values()).map(({ entry }) => entry.text)).toEqual([
      keys.text,
      quote.text,
      personal.text,
    ]);
    expect(waitingFor(state.contacts.values(), garden).map(({ entry }) => entry.text)).toEqual([
      quote.text,
    ]);
    const received = change({ kind: "fulfill", entryId: quote.id, fulfilled: true });
    const closed = commit(
      [
        received,
        received,
        change({ kind: "editEntry", entry: { ...quote, text: "Fencing estimate" } }),
      ],
      state,
    );
    expect(closed.events).toHaveLength(state.events.length + 2);
    expect(waitingFor(closed.contacts.values(), garden)).toEqual([]);
    expect(
      closed.contacts.get(id)?.entries.find((entry) => entry.id === quote.id)?.fulfilledAt,
    ).toEqual(closed.events.at(-2)?.at);
    const open = commit(
      [
        change({ kind: "fulfill", entryId: quote.id, fulfilled: false }),
        change({ kind: "removeEntry", entryId: note.id }),
      ],
      closed,
    );
    expect(waitingFor(open.contacts.values(), garden)[0]?.entry.text).toBe("Fencing estimate");
    expect(open.contacts.get(id)?.entries).toHaveLength(3);
    expect(open.tasks.size + open.dayEntries.size + open.reviewItems.size).toBe(0);
  });

  it("deduplicates exact sender queries while keeping contact mail out of unrelated projects", () => {
    const state = setup();
    const contacts = [...state.contacts.values()];
    const project = state.projects.get(garden)!;
    const index = contactsByEmail(contacts);
    expect(index.get(profile.emails[1]!)?.id).toBe(id);
    expect(index.has("sam+other@example.com")).toBe(false);
    expect(
      activeMailRules(
        [{ ...project, emailRules: [{ kind: "address", value: profile.emails[0]! }] }],
        contacts,
      ),
    ).toHaveLength(2);
    expect(
      projectMail(project, [
        {
          id: "1",
          title: "Hi",
          sender: profile.emails[0]!,
          date: now,
          excerpt: "Hello",
          url: null,
        },
      ]),
    ).toEqual([]);
    expect(
      contactsByEmail([...contacts, { ...contacts[0]!, id: other }]).get(profile.emails[0]!),
    ).toBeNull();
    const edited = commit([change({ kind: "edit", name: "Sam", emails: [] })], state);
    expect(activeMailRules([], edited.contacts.values())).toEqual([]);
    expect(edited.contacts.get(id)?.entries).toEqual(contacts[0]?.entries);
  });

  it("rejects ambiguous mailboxes, invalid dates, missing links, lost history and agent removal", () => {
    const state = setup();
    for (const command of [
      change(create, other),
      change({ ...create, emails: ["*@example.org"] }, other),
      change({ ...create, emails: ["a@b.com", "a@b.com"] }, other),
      change({ ...create, name: "   ", emails: [] }, other),
      change({ kind: "project", projectId: garden, linked: false }),
      change({ kind: "fulfill", entryId: note.id, fulfilled: true }),
      change({ kind: "editEntry", entry: { ...quote, dueDate: "2026-02-29" } }),
      change({ kind: "editEntry", entry: { ...quote, projectId: ProjectId.make("p_99999999") } }),
    ])
      expect(Result.isFailure(planBatch(state, [command], { actor }))).toBe(true);
    const agent = { kind: "agent" as const, chatId: ChatId.make("c_00000001"), model: "test" };
    for (const command of [
      change({ kind: "remove" }),
      change({ ...create, emails: ["another@example.com"] }, other),
      change({ kind: "edit", ...profile }),
      change({ kind: "addEntry", entry: { ...note, id: generateEventId() } }),
    ])
      expect(
        Result.isFailure(planBatch(state, [command], { actor: agent })),
      ).toBe(true);
    expect(supportsSyncEvents(9)).toBe(false);
  });
});
