import { workspaceContract } from "@yatma/contracts/workspace";
import {
  BatchId,
  ContactId,
  emptyFolded,
  Event,
  foldEvents,
  generateEventId,
  PERSONAL_THREAD_ID,
  ProjectId,
  TaskId,
  type FoldedEntities,
} from "@yatma/core";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "vite-plus/test";

import { createLocalMutationWriter, localUserActor } from "../application/mutations";
import { createWorkspaceMcp } from "./workspaceMcp";

const agent = { kind: "agent" as const, chatId: PERSONAL_THREAD_ID, model: "fixture" };
const user = localUserActor("device");
const garden = ProjectId.make("p_00000001");
const task = TaskId.make("t_00000001");
const other = TaskId.make("t_00000002");
const sam = ContactId.make("ct_00000001");

function harness() {
  let state: FoldedEntities = emptyFolded();
  let commits = 0;
  const writer = createLocalMutationWriter({
    readSnapshot: async () => ({ folded: state, deviceId: "device", lastSeenAt: null }),
    commitBatch: async (events) => {
      commits++;
      return foldEvents([...state.events, ...events]);
    },
    publish: (next) => {
      state = next;
    },
    sessionGeneration: () => 0,
    now: () => "2026-12-15T00:00:00.000Z",
  });
  function turn() {
    const batchId = BatchId.make("local:" + generateEventId());
    const mcp = createWorkspaceMcp({
      workspace: state,
      batchId,
      execute: (plan) => writer.execute(plan, agent, { batchId }),
    });
    const call = mcp["tools/call"];
    const apply = (...ops: unknown[]) =>
      call({ name: "apply_changes", arguments: { reason: "Plan the garden", ops } });
    const undo = () =>
      writer.executeUndo(
        batchId,
        state.events.filter((event) => event.batch === batchId),
        user,
        "Changed plans",
      );
    return { call, apply, undo, tools: mcp["tools/list"]().tools };
  }
  return {
    turn,
    writer,
    get state() {
      return state;
    },
    get commits() {
      return commits;
    },
  };
}

const setup = [
  { op: "create_project", title: "Garden", ref: "$garden", description: "Spring planting" },
  { op: "create_contact", name: "Sam", ref: "$sam" },
  { op: "create_task", title: "Measure fence", projectId: "$garden", scheduledDate: "2026-12-16" },
  {
    op: "create_expectation",
    text: "Fence quote",
    dueDate: "2026-12-18",
    contactId: "$sam",
    projectId: "$garden",
  },
];

describe("in-process workspace MCP", () => {
  it("discovers the contract and commits a related setup atomically with one recoverable Undo", async () => {
    const h = harness();
    const turn = h.turn();
    expect(turn.tools.map((tool) => tool.name)).toEqual(Object.keys(workspaceContract));
    const tools = JSON.stringify(turn.tools);
    for (const name of [
      "create_project",
      "update_task",
      "create_expectation",
      "fulfill_expectation",
      "placement",
    ])
      expect(tools).toContain(name);
    expect(tools).not.toContain("emailRules");
    expect((await turn.apply(...setup)).structuredContent).toMatchObject({
      ok: true,
      eventCount: 6,
    });
    expect(h.commits).toBe(1);
    const [project] = h.state.projects.values();
    const [contact] = h.state.contacts.values();
    expect(contact?.projectIds).toEqual([project!.id]);
    expect([...h.state.tasks.values()]).toMatchObject([
      { title: "Measure fence", projectId: project!.id },
    ]);
    expect((await turn.call({ name: "list_expectations" })).structuredContent).toMatchObject({
      expectations: [
        {
          text: "Fence quote",
          name: "Sam",
          contactId: contact!.id,
          projectId: project!.id,
          dueDate: "2026-12-18",
        },
      ],
    });
    expect((await turn.call({ name: "list_projects" })).structuredContent).toMatchObject({
      projects: [{ title: "Garden" }],
    });
    expect(
      (await turn.call({ name: "list_tasks", arguments: { projectId: project!.id } }))
        .structuredContent,
    ).toMatchObject({ total: 1 });
    for (const event of h.state.events) {
      expect(event).toMatchObject({ by: agent, reason: "Plan the garden" });
      expect(Schema.is(Event)(event)).toBe(true);
    }
    const result = await turn.undo();
    expect(result.skipped).toEqual([]);
    expect(h.state.contacts.size).toBe(0);
    expect(h.state.projects.get(project!.id)?.archivedAt).toBeTruthy();
    expect([...h.state.tasks.values()][0]?.deletedAt).toBeTruthy();
  });

  it("rejects bad or unauthorized operations without partial writes", async () => {
    const h = harness();
    const { apply, call } = h.turn();
    for (const invalid of [
      null,
      { op: "unknown" },
      { op: "create_task", title: " " },
      { ...setup[3], dueDate: "2026-02-29" },
      { ...setup[1], ref: "$garden" },
      { ...setup[3], contactId: "$unknown" },
      { ...setup[2], projectId: garden },
      { op: "create_contact", name: "Private", emails: ["sam@example.org"] },
      { op: "update_project", projectId: garden, emailRules: [] },
      { op: "update_task", taskId: task, status: "done" },
    ])
      expect((await apply(...setup, invalid)).isError).toBe(true);
    for (const name of ["__proto__", "constructor", "send_mail"])
      expect((await call({ name })).isError).toBe(true);
    expect(h.commits).toBe(0);
    for (const change of [
      { kind: "create" as const, name: "Sam", emails: ["sam@example.org"] },
      { kind: "remove" as const },
    ]) {
      await expect(
        h.writer.execute(
          [{ type: "contact.change", contactId: sam, reason: "Import", change }],
          agent,
        ),
      ).rejects.toThrow();
      expect(
        Schema.is(Event)({
          v: 1,
          id: generateEventId(),
          at: "2026-12-15T00:00:00.000Z",
          type: "contact.changed",
          by: agent,
          contactId: sam,
          change,
          reason: "Import",
        }),
      ).toBe(false);
    }
  });

  it("reschedules, marks received, and undoes multiple rounds without exposing addresses or notes", async () => {
    const h = harness();
    const id = generateEventId();
    await h.writer.execute(
      [
        {
          type: "contact.change",
          contactId: sam,
          change: { kind: "create", name: "Sam", emails: ["sam@example.org"] },
        },
        {
          type: "contact.change",
          contactId: sam,
          change: {
            kind: "addEntry",
            entry: { id: generateEventId(), kind: "note", projectId: null, text: "Private note" },
          },
        },
        {
          type: "contact.change",
          contactId: sam,
          change: {
            kind: "addEntry",
            entry: {
              id,
              kind: "expectation",
              projectId: null,
              text: "Quote",
              dueDate: "2026-12-18",
            },
          },
        },
      ],
      user,
    );
    const { call, apply, undo } = h.turn();
    const people = await call({ name: "list_contacts", arguments: { name: "sam" } });
    expect(people.structuredContent).toEqual({
      contacts: [{ id: sam, name: "Sam", projectIds: [] }],
    });
    const update = {
      op: "update_expectation",
      contactId: sam,
      expectationId: id,
      dueDate: "2026-12-23",
      reminderTime: "14:30",
    };
    expect((await apply({ ...update, reminderTime: "24:00" })).isError).toBe(true);
    expect((await apply(update)).isError).toBe(false);
    expect(h.state.contacts.get(sam)?.entries[0]).toMatchObject({ reminderTime: "14:30" });
    expect(
      (await call({ name: "list_expectations", arguments: { dueThrough: "2026-12-20" } }))
        .structuredContent,
    ).toEqual({ expectations: [] });
    expect(
      (await apply({ op: "fulfill_expectation", contactId: sam, expectationId: id })).isError,
    ).toBe(false);
    expect((await call({ name: "list_expectations" })).structuredContent).toEqual({
      expectations: [],
    });
    expect((await undo()).skipped).toEqual([]);
    expect(h.state.contacts.get(sam)?.entries[0]).toMatchObject({
      dueDate: "2026-12-18",
      fulfilledAt: null,
      text: "Quote",
    });
    expect(h.state.contacts.get(sam)?.entries[0]).not.toHaveProperty("reminderTime");
  });

  it("keeps a later manual change to an expectation and its required contact link", async () => {
    const h = harness();
    const { apply, undo } = h.turn();
    await apply(...setup);
    const [person] = h.state.contacts.values();
    const entry = person!.entries[0]!;
    await h.writer.execute(
      [
        {
          type: "contact.change",
          contactId: person!.id,
          change: { kind: "editEntry", entry: { ...entry, text: "Manual edit" } },
        },
      ],
      user,
    );
    expect((await undo()).skipped.length).toBeGreaterThan(0);
    expect(h.state.contacts.get(person!.id)?.entries[0]?.text).toBe("Manual edit");
    expect(h.state.contacts.get(person!.id)?.projectIds).toEqual(person!.projectIds);
    expect(h.state.projects.get(person!.projectIds[0]!)?.archivedAt).toBeNull();
  });

  it("moves, schedules and reorders a task, then restores its original position and project", async () => {
    const h = harness();
    await h.writer.execute(
      [
        { type: "project.create", projectId: garden, input: { title: "Garden" } },
        { type: "task.create", taskId: task, input: { title: "A" } },
        { type: "task.create", taskId: other, input: { title: "B" } },
      ],
      user,
    );
    const { apply, undo } = h.turn();
    const previous = h.state.tasks.get(other)!.position;
    expect(
      (
        await apply({
          op: "update_task",
          taskId: other,
          projectId: garden,
          scheduledDate: "2026-12-16",
          placement: { kind: "before", taskId: task },
        })
      ).isError,
    ).toBe(false);
    expect(h.state.tasks.get(other)).toMatchObject({
      projectId: garden,
      scheduledDate: "2026-12-16",
    });
    expect(h.state.tasks.get(other)!.position < h.state.tasks.get(task)!.position).toBe(true);
    expect((await undo()).skipped).toEqual([]);
    expect(h.state.tasks.get(other)).toMatchObject({
      projectId: null,
      scheduledDate: null,
      position: previous,
    });
  });
});
