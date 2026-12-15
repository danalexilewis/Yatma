import type { Event } from "@yatma/core";
import { DeviceId, EventId, TaskId, reviewItemId } from "@yatma/core";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import * as api from "./database";

type Files = Record<string, string>;
const { workspaces, commitWorkspace } = vi.hoisted(() => {
  const workspaces = new Map<string, Files>();
  const commitWorkspace = vi.fn(async (name: string, before: Files, after: Files) => {
    expect(before).toEqual(workspaces.get(name) ?? {});
    workspaces.set(name, { ...after });
  });
  return { workspaces, commitWorkspace };
});
vi.mock("./journal", () => ({
  readWorkspace: async (name: string) => ({ ...workspaces.get(name) }),
  commitWorkspace,
}));
vi.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA-256" },
  digestStringAsync: async (_algorithm: string, value: string) => `hash-${value}`,
}));
vi.mock("react-native", () => ({ Platform: { OS: "ios" } }));

const actor = { kind: "user" as const, deviceId: DeviceId.make("device-test") };
function taskEvent(id: number, title: string, seq?: number): Event {
  return {
    v: 1,
    id: EventId.make(id.toString(32).toUpperCase().padStart(26, "0")),
    at: `2026-10-15T00:00:${String(id).padStart(2, "0")}.000Z`,
    by: actor,
    type: "task.created",
    taskId: TaskId.make(`t_${id.toString(32).toUpperCase().padStart(8, "A")}`),
    projectId: null,
    title,
    status: "todo",
    quadrant: null,
    position: `p${id}`,
    ...(seq === undefined ? {} : { seq }),
  };
}

function dailyFixture(): readonly Event[] {
  const at = "2026-10-15T01:00:00.000Z";
  const base = { v: 1 as const, at, by: actor };
  const id = (seed: string) => EventId.make(seed.padStart(26, "0"));
  return [
    {
      ...base,
      id: id("D1"),
      type: "day.created",
      day: {
        id: "day-a",
        date: "2026-10-15",
        timezone: "Pacific/Auckland",
        assembled: true,
        suppressedBreakOrigins: [],
        createdAt: at,
        updatedAt: at,
      },
    },
    {
      ...base,
      id: id("D2"),
      type: "dayEntry.created",
      entry: {
        id: "entry-a",
        dayId: "day-a",
        kind: "task",
        taskId: TaskId.make("t_AAAAAAA1"),
        title: "Today's work",
        allocationMinutes: 30,
        position: "a",
        status: "pending",
        origin: "task:t_AAAAAAA1",
        manual: false,
        carryOrder: null,
        preparation: false,
        resumeEntryId: null,
        createdAt: at,
        updatedAt: at,
      },
    },
    {
      ...base,
      id: id("D3"),
      type: "workInterval.created",
      interval: {
        id: "interval-a",
        dayId: "day-a",
        entryId: "entry-a",
        deviceId: actor.deviceId,
        startedAt: at,
        endedAt: null,
        correctedSeconds: null,
        updatedAt: at,
      },
    },
    {
      ...base,
      id: id("D4"),
      type: "stackTemplate.saved",
      template: {
        id: "routine",
        version: 1,
        title: "Routine",
        items: [{ key: "prepare", kind: "activity", title: "Prepare", allocationMinutes: 5 }],
        updatedAt: at,
      },
    },
    {
      ...base,
      id: id("D5"),
      type: "stackPreferences.updated",
      set: { scene: "rain", workIntervalMinutes: 90 },
    },
  ];
}

beforeEach(async () => {
  workspaces.clear();
  commitWorkspace.mockClear();
  await api.selectLocalAccount(null);
  await api.openDatabase();
});

describe("local journal transactions", () => {
  it("stores review decisions across reload and duplicate sync", async () => {
    const at = "2026-11-11T00:00:00.000Z";
    const itemId = reviewItemId("gmail", "mail:1");
    const received: Event = {
      v: 1,
      id: EventId.make("000000000000000000000000R1"),
      at,
      by: actor,
      type: "review.received",
      item: {
        id: itemId,
        taskId: null,
        source: "gmail",
        sourceId: "mail:1",
        sourceRevision: "1",
        title: "Client request",
        sourceText: "Please review",
        sourceUrl: "https://mail.google.com/",
        receivedAt: at,
        updatedAt: at,
        disposition: "pending",
        reason: null,
        revisitOn: null,
        seenAt: null,
      },
    };
    const decided: Event = {
      v: 1,
      id: EventId.make("000000000000000000000000R2"),
      at: "2026-11-11T00:00:01.000Z",
      by: actor,
      type: "review.updated",
      itemId,
      set: { disposition: "later", reason: "Need the brief", revisitOn: "2026-11-13" },
      prev: { disposition: "pending", reason: null, revisitOn: null },
    };
    await api.commitLocalBatch([received, decided]);
    const { folded } = await api.hydrateLocalState();
    expect(folded.reviewItems.get(itemId)).toMatchObject({
      disposition: "later",
      revisitOn: "2026-11-13",
    });
    await api.upsertRemoteEvents([received, decided]);
    const reloaded = await api.hydrateLocalState();
    expect(reloaded.folded.reviewItems.size).toBe(1);
    expect(reloaded.folded.reviewItems.get(itemId)?.reason).toBe("Need the brief");
    expect(reloaded.folded.tasks.size).toBe(0);
    expect(reloaded.folded.dayEntries.size).toBe(0);
  });

  it("commits and hydrates every daily record kind without creating backlog tasks", async () => {
    const events = dailyFixture();
    await api.commitLocalBatch(events);
    await api.commitLocalBatch(events);
    const hydrated = await api.hydrateLocalState();
    expect(hydrated.folded.days.get("day-a")?.timezone).toBe("Pacific/Auckland");
    expect(hydrated.folded.dayEntries.get("entry-a")?.allocationMinutes).toBe(30);
    expect(hydrated.folded.workIntervals.get("interval-a")?.endedAt).toBeNull();
    expect(hydrated.folded.stackTemplates.get("routine")?.items).toHaveLength(1);
    expect(hydrated.folded.stackPreferences.get("default")?.scene).toBe("rain");
    expect(hydrated.folded.tasks.size).toBe(0);
    expect(await api.loadAllEvents()).toHaveLength(5);
    expect(workspaces.get("personal")?.["days/2026-10-15.md"]).toContain("Today's work");
  });

  it("retains a manual allocation after a later concurrent assembly reaches the same entry", async () => {
    const fixture = dailyFixture();
    await api.commitLocalBatch(fixture);
    const original = fixture.find((event) => event.type === "dayEntry.created");
    if (original?.type !== "dayEntry.created") throw new Error("missing fixture entry");
    const update: Event = {
      v: 1,
      id: EventId.make("000000000000000000000000F1"),
      at: "2026-10-15T01:01:00.000Z",
      by: actor,
      type: "dayEntry.updated",
      entryId: original.entry.id,
      set: { allocationMinutes: 45, manual: true },
    };
    const lateCreation: Event = {
      ...original,
      id: EventId.make("000000000000000000000000F2"),
      at: "2026-10-15T01:02:00.000Z",
      entry: { ...original.entry, allocationMinutes: 15 },
    };
    await api.mergeRemoteBatch([lateCreation, update], { key: "after", after: 22 });
    const hydrated = await api.hydrateLocalState();
    expect(hydrated.folded.dayEntries.size).toBe(1);
    expect(hydrated.folded.dayEntries.get(original.entry.id)).toMatchObject({
      allocationMinutes: 45,
      manual: true,
    });
  });

  it("rolls back an entire day transfer and interval close when the commit fails", async () => {
    const source = dailyFixture();
    await api.commitLocalBatch(source);
    const at = "2026-10-15T01:10:00.000Z";
    const base = { v: 1 as const, at, by: actor };
    const entryCreated = source.find((event) => event.type === "dayEntry.created");
    if (entryCreated?.type !== "dayEntry.created") throw new Error("missing fixture entry");
    const transfer: readonly Event[] = [
      {
        ...base,
        id: EventId.make("000000000000000000000000E1"),
        type: "day.created",
        day: {
          id: "day-b",
          date: "2026-10-16",
          timezone: "Pacific/Auckland",
          assembled: false,
          suppressedBreakOrigins: [],
          createdAt: at,
          updatedAt: at,
        },
      },
      {
        ...base,
        id: EventId.make("000000000000000000000000E2"),
        type: "dayEntry.updated",
        entryId: "entry-a",
        set: { status: "deferred" },
      },
      {
        ...base,
        id: EventId.make("000000000000000000000000E3"),
        type: "workInterval.updated",
        intervalId: "interval-a",
        set: { endedAt: at },
      },
      {
        ...base,
        id: EventId.make("000000000000000000000000E4"),
        type: "dayEntry.created",
        entry: {
          ...entryCreated.entry,
          id: "entry-b",
          dayId: "day-b",
          allocationMinutes: 20,
          carryOrder: at,
          createdAt: at,
          updatedAt: at,
        },
      },
    ];
    commitWorkspace.mockRejectedValueOnce(new Error("injected commit failure"));
    await expect(api.mergeRemoteBatch(transfer, { key: "after", after: 30 })).rejects.toThrow(
      "injected commit failure",
    );
    expect(await api.loadAllEvents()).toHaveLength(5);
    expect(await api.getSyncMeta("after")).toBeNull();
    const unchanged = await api.hydrateLocalState();
    expect(unchanged.folded.dayEntries.get("entry-a")?.status).toBe("pending");
    expect(unchanged.folded.workIntervals.get("interval-a")?.endedAt).toBeNull();
    expect(unchanged.folded.days.has("day-b")).toBe(false);

    await api.mergeRemoteBatch(transfer, { key: "after", after: 30 });
    const committed = await api.hydrateLocalState();
    expect(committed.folded.dayEntries.get("entry-a")?.status).toBe("deferred");
    expect(committed.folded.workIntervals.get("interval-a")?.endedAt).toBe(at);
    expect(committed.folded.dayEntries.get("entry-b")?.allocationMinutes).toBe(20);
  });

  it("isolates each account workspace and retains its data when switching", async () => {
    await api.selectLocalAccount("account-a");
    await api.appendEvent(taskEvent(6, "Account A"));
    await api.selectLocalAccount("account-b");
    expect(await api.loadAllEvents()).toHaveLength(0);
    await api.appendEvent(taskEvent(7, "Account B"));
    await api.selectLocalAccount("account-a");
    expect(
      (await api.loadAllEvents()).map((event) =>
        event.type === "task.created" ? event.title : "",
      ),
    ).toEqual(["Account A"]);
    await api.selectLocalAccount(null);
    expect(await api.loadAllEvents()).toHaveLength(0);
  });

  it("keeps a journal and cursor bound to the original personal Worker", async () => {
    await api.selectLocalAccount("user_a");
    await api.bindWorkspaceOrigin("user_a", "https://a.example");
    await api.setSyncMeta("after", "12");
    await api.bindWorkspaceOrigin("user_a", "https://a.example");
    await expect(api.bindWorkspaceOrigin("user_a", "https://b.example")).rejects.toThrow();
    await api.selectLocalAccount("user_b");
    await expect(api.bindWorkspaceOrigin("user_a", "https://a.example")).rejects.toThrow();
    await api.setSyncMeta("after", "1");
    await expect(api.bindWorkspaceOrigin("user_b", "https://b.example")).rejects.toThrow();
    expect(await api.getSyncMeta("personal.origin")).toBeNull();
  });

  it("wipes only the selected account workspace", async () => {
    await api.selectLocalAccount("delete-a");
    await api.appendEvent(taskEvent(8, "Delete A"));
    await api.selectLocalAccount("delete-b");
    await api.appendEvent(taskEvent(9, "Keep B"));
    await expect(api.wipeLocalData("delete-a")).rejects.toThrow("Account changed");
    await api.selectLocalAccount("delete-a");
    await api.wipeLocalData("delete-a");
    expect(workspaces.get("account-hash-delete-a")?.["tasks/t_AAAAAAA8.md"]).toBeUndefined();
    expect(workspaces.get("account-hash-delete-b")?.["tasks/t_AAAAAAA9.md"]).toContain("Keep B");
    expect(await api.loadAllEvents()).toHaveLength(0);
    await api.selectLocalAccount("delete-b");
    expect(
      (await api.loadAllEvents()).map((event) =>
        event.type === "task.created" ? event.title : "",
      ),
    ).toEqual(["Keep B"]);
  });

  it("serializes overlapping local commits against the latest files", async () => {
    const first = taskEvent(1, "First");
    const second = taskEvent(2, "Second");
    await Promise.all([api.commitLocalBatch([first]), api.commitLocalBatch([second])]);

    const loaded = await api.loadAllEvents();
    const hydrated = await api.hydrateLocalState();
    expect(loaded.map((event) => event.id)).toEqual([first.id, second.id]);
    expect(hydrated.folded.tasks.size).toBe(2);
  });

  it("deduplicates identical remote IDs and rejects conflicting historical content", async () => {
    const event = taskEvent(3, "Remote", 11);
    await api.mergeRemoteBatch([event], { key: "after", after: 11 });
    await expect(api.mergeRemoteBatch([event], { key: "after", after: 11 })).resolves.toBeDefined();
    await expect(
      api.mergeRemoteBatch([taskEvent(3, "Conflict", 11)], { key: "after", after: 12 }),
    ).rejects.toThrow(/event conflict/);
    expect(await api.loadAllEvents()).toHaveLength(1);
    expect(await api.getSyncMeta("after")).toBe("11");
  });

  it("rolls back remote events and cursor when the commit fails, and keeps cursor monotonic", async () => {
    commitWorkspace.mockRejectedValueOnce(new Error("injected commit failure"));
    const event = taskEvent(4, "Atomic", 14);
    await expect(api.mergeRemoteBatch([event], { key: "after", after: 14 })).rejects.toThrow(
      "injected commit failure",
    );
    expect(await api.loadAllEvents()).toHaveLength(0);
    expect(await api.getSyncMeta("after")).toBeNull();

    await api.mergeRemoteBatch([event], { key: "after", after: 14 });
    const files = workspaces.get("personal");
    expect(files?.["tasks/t_AAAAAAA4.md"]).toContain("Atomic");
    expect(JSON.parse(files?.[".yatma/state.json"] ?? "{}")).toMatchObject({
      events: [event],
      meta: { after: "14" },
    });
    await api.mergeRemoteBatch([], { key: "after", after: 9 });
    expect(await api.getSyncMeta("after")).toBe("14");
  });

  it("acknowledges idempotently without changing payload content", async () => {
    const event = taskEvent(5, "Outbox");
    await api.commitLocalBatch([event]);
    expect(await api.loadOutboxEvents()).toEqual([event]);
    await api.acknowledgeEvents([{ id: event.id, seq: 15 }]);
    await api.acknowledgeEvents([{ id: event.id, seq: 15 }]);
    expect(await api.loadOutboxEvents()).toEqual([]);
    expect(await api.loadAllEvents()).toEqual([{ ...event, seq: 15 }]);
    await expect(api.acknowledgeEvents([{ id: event.id, seq: 16 }])).rejects.toThrow(
      /sequence conflict/,
    );
  });

  it("rejects unsupported remote events without writing events or advancing the cursor", async () => {
    const unsupported = {
      ...taskEvent(10, "Future", 20),
      type: "future.created",
    } as unknown as Event;
    await expect(api.mergeRemoteBatch([unsupported], { key: "after", after: 20 })).rejects.toThrow(
      /Unsupported or invalid incoming event/,
    );
    expect(await api.loadAllEvents()).toEqual([]);
    expect(await api.getSyncMeta("after")).toBeNull();
  });

  it("imports an external title edit exactly once into the outbox", async () => {
    const event = taskEvent(1, "Original", 1);
    if (event.type !== "task.created") throw new Error("Expected task fixture");
    await api.mergeRemoteBatch([event], { key: "after", after: 1 });
    const files = workspaces.get("personal");
    const path = `tasks/${event.taskId}.md`;
    if (!files?.[path]) throw new Error("Missing task document");
    files[path] = files[path].replace("Original", "Edited offline");
    await api.openDatabase();
    const hydrated = await api.hydrateLocalState();
    expect(hydrated.folded.tasks.get(event.taskId)?.title).toBe("Edited offline");
    expect(await api.loadOutboxEvents()).toMatchObject([
      {
        type: "task.updated",
        taskId: event.taskId,
        set: { title: "Edited offline" },
        prev: { title: "Original" },
      },
    ]);
    expect(await api.getSyncMeta("after")).toBe("1");
  });

  it.each(["missing", "malformed"])(
    "preserves the workspace when an existing task is %s",
    async (condition) => {
      await api.commitLocalBatch([taskEvent(1, "Original")]);
      const files = workspaces.get("personal");
      if (!files) throw new Error("Missing workspace");
      const path = "tasks/t_AAAAAAA1.md";
      expect(files[path]).toContain("Original");
      if (condition === "missing") delete files[path];
      else files[path] = "---\ntitle: [unfinished";
      const before = { ...files };
      await expect(api.hydrateLocalState()).rejects.toThrow();
      await expect(api.commitLocalBatch([taskEvent(2, "Later")])).rejects.toThrow();
      expect(workspaces.get("personal")).toEqual(before);
    },
  );

  it("fails hydration and later commits when persisted journal records cannot be read", async () => {
    const event = taskEvent(11, "Future");
    const files = {
      ".yatma/state.json": JSON.stringify({
        version: 1,
        events: [{ ...event, type: "future.created", seq: 21 }],
        meta: {},
      }),
    };
    workspaces.set("personal", files);
    await expect(api.hydrateLocalState()).rejects.toThrow(/Unsupported or invalid stored event/);
    await expect(api.commitLocalBatch([taskEvent(12, "Must not commit")])).rejects.toThrow(
      /Unsupported or invalid stored event/,
    );
    expect(workspaces.get("personal")).toEqual(files);
  });
});

it("round-trips checklist strings and completion through Markdown and replay", async () => {
  const created = taskEvent(20, "Checklist task");
  if (created.type !== "task.created") throw new Error("Expected task fixture");
  const todos = [{ text: "One plain item", done: true }];
  const updated: Event = {
    v: 1,
    id: EventId.make("000000000000000000000000T1"),
    at: "2026-11-11T00:00:00.000Z",
    by: actor,
    type: "task.updated",
    taskId: created.taskId,
    set: { todos },
    prev: { todos: [] },
  };
  await api.commitLocalBatch([created, updated]);
  const document = workspaces.get("personal")?.[`tasks/${created.taskId}.md`];
  expect(document).toContain("Checklist task");
  expect(document).toContain("One plain item");
  const reloaded = await api.hydrateLocalState();
  expect(reloaded.folded.tasks.get(created.taskId)?.todos).toEqual(todos);
  expect(reloaded.folded.tasks.size).toBe(1);
});

it("imports phone folder edits and keeps user files on local wipe", async () => {
  await api.commitLocalBatch([taskEvent(1, "Original")]);
  const files = workspaces.get("personal")!;
  files[".yatma/task-folder.json"] = JSON.stringify({ uri: "file:///selected" });
  const name = "t_AAAAAAA1.md";
  files["linked/" + name] = files["tasks/" + name]!.replace("Original", "From phone");
  const state = await api.hydrateLocalState();
  expect([...state.folded.tasks.values()][0]?.title).toBe("From phone");
  await api.commitLocalBatch([taskEvent(2, "Another")]);
  const saved = workspaces.get("personal")!;
  expect(saved["linked/t_AAAAAAA2.md"]).toContain("Another");
  expect(saved["tasks/" + name]).toBe(saved["linked/" + name]);
  await api.wipeLocalData();
  expect(workspaces.get("personal")!["linked/" + name]).toBe(saved["linked/" + name]);
  expect(workspaces.get("personal")![".yatma/task-folder.json"]).toBeUndefined();
});

it("saves morning review metadata without rewriting tasks and rejects a stale workspace", async () => {
  const key = "preference.morningReview";
  await api.upsertRemoteEvents([taskEvent(7, "Saved task")]);
  const before = (await api.hydrateLocalState()).folded.events;
  await api.workspacePreference(null, key, () => "08:00");
  expect(await api.workspacePreference(null, key, (time) => `${time} reviewed`))
    .toBe("08:00 reviewed");
  expect((await api.hydrateLocalState()).folded.events).toEqual(before);

  commitWorkspace.mockRejectedValueOnce(Error("Disk full"));
  await expect(api.workspacePreference(null, key, () => "09:00")).rejects.toThrow("Disk full");
  expect(await api.workspacePreference(null, key)).toBe("08:00 reviewed");

  await api.selectLocalAccount("other");
  await expect(api.workspacePreference(null, key, () => "stale")).rejects.toThrow("Account changed");
  expect(await api.workspacePreference("other", key)).toBeNull();
  await api.selectLocalAccount(null);
  expect(await api.workspacePreference(null, key)).toBe("08:00 reviewed");
});
