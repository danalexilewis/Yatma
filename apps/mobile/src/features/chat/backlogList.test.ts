import { formatRef, PERSONAL_THREAD_ID, threadMessageKey, type ThreadMessage } from "@yatma/core";
import { describe, expect, it } from "vite-plus/test";

import { latestTaskListMessageKey, presentTaskLists } from "./backlogList";
import { flattenThreadMessages } from "./messageParts";

const first = formatRef("task", "t_AAAAAAA1", "One");
const second = formatRef("task", "t_AAAAAAA2", "Two");
const third = formatRef("task", "t_AAAAAAA3", "Three");

function entry(
  id: string,
  role: "system" | "assistant" | "user",
  text: string,
  at = "2026-12-02T00:00:00Z",
): ThreadMessage {
  return {
    chatId: PERSONAL_THREAD_ID,
    message: { id, role, at, text },
  };
}

function backlogText(refs: readonly string[]): string {
  const count = refs.length;
  return [
    `Your open backlog: ${count} ${count === 1 ? "task" : "tasks"} (${count} to do, 0 in progress).`,
    ...refs,
  ].join("\n");
}

function kindsFor(id: string, rows: readonly { kind: string; entry: ThreadMessage }[]) {
  return rows.filter((row) => row.entry.message.id === id).map((row) => row.kind);
}

function taskIdsOf(rows: readonly { kind: string; part?: { kind: string; taskId?: string } }[]) {
  return rows.flatMap((row) =>
    row.kind === "part" && row.part?.kind === "task" && row.part.taskId ? [row.part.taskId] : [],
  );
}

describe("task list presentation", () => {
  it("collapses both historical and latest lists across a user message", () => {
    const older = entry("list-1", "system", backlogText([first, second]), "2026-12-02T00:00:00Z");
    const note = entry("user-1", "user", "ok", "2026-12-02T00:30:00Z");
    const newer = entry("list-2", "system", backlogText([first]), "2026-12-02T01:00:00Z");
    const presented = presentTaskLists(flattenThreadMessages([older, note, newer]), {
      latestKey: latestTaskListMessageKey([older, note, newer]),
      expandedKeys: new Set(),
    });
    expect(kindsFor("list-1", presented)).toEqual(["heading", "taskListSummary"]);
    expect(presented.find((row) => row.kind === "taskListSummary")).toMatchObject({
      taskIds: ["t_AAAAAAA1", "t_AAAAAAA2"],
      expanded: false,
    });
    expect(kindsFor("list-2", presented)).toEqual(["heading", "taskListSummary"]);
  });

  it("merges consecutive list-only receipts into one deduped latest list", () => {
    const firstList = entry(
      "list-1",
      "system",
      backlogText([first, second]),
      "2026-12-02T00:00:00Z",
    );
    const secondList = entry("list-2", "system", backlogText([first]), "2026-12-02T01:00:00Z");
    const thirdList = entry(
      "list-3",
      "system",
      backlogText([first, third]),
      "2026-12-02T02:00:00Z",
    );
    const presented = presentTaskLists(flattenThreadMessages([firstList, secondList, thirdList]), {
      latestKey: threadMessageKey(thirdList),
      expandedKeys: new Set([threadMessageKey(thirdList)]),
    });
    expect(presented.filter((row) => row.kind === "heading")).toHaveLength(1);
    expect(presented.find((row) => row.kind === "taskListSummary")).toMatchObject({
      expanded: true,
    });
    expect(presented[0]).toMatchObject({ kind: "heading", entry: { message: { id: "list-3" } } });
    expect(presented.every((row) => row.entry.message.id === "list-3")).toBe(true);
    expect(taskIdsOf(presented)).toEqual(["t_AAAAAAA1", "t_AAAAAAA3", "t_AAAAAAA2"]);
  });

  it("merges consecutive older lists into one disclosure, newest order first", () => {
    const firstList = entry("list-1", "system", backlogText([first]), "2026-12-02T00:00:00Z");
    const secondList = entry("list-2", "assistant", `${first}\n${second}`, "2026-12-02T01:00:00Z");
    const note = entry("user-1", "user", "ok", "2026-12-02T01:30:00Z");
    const latest = entry("list-3", "system", backlogText([third]), "2026-12-02T02:00:00Z");
    const presented = presentTaskLists(
      flattenThreadMessages([firstList, secondList, note, latest]),
      {
        latestKey: threadMessageKey(latest),
        expandedKeys: new Set(),
      },
    );
    expect(kindsFor("list-1", presented)).toEqual([]);
    expect(kindsFor("list-2", presented)).toEqual(["heading", "taskListSummary"]);
    expect(presented.find((row) => row.kind === "taskListSummary")).toMatchObject({
      taskIds: ["t_AAAAAAA1", "t_AAAAAAA2"],
      expanded: false,
    });
    expect(kindsFor("list-3", presented)).toEqual(["heading", "taskListSummary"]);
  });

  it("does not merge lists when a user message sits between them", () => {
    const older = entry("list-1", "system", backlogText([first, second]), "2026-12-02T00:00:00Z");
    const note = entry("user-1", "user", "wait", "2026-12-02T00:30:00Z");
    const newer = entry("list-2", "system", backlogText([first]), "2026-12-02T01:00:00Z");
    const presented = presentTaskLists(flattenThreadMessages([older, note, newer]), {
      latestKey: threadMessageKey(newer),
      expandedKeys: new Set(),
    });
    expect(kindsFor("list-1", presented)).toEqual(["heading", "taskListSummary"]);
    expect(kindsFor("user-1", presented)).toEqual(["heading", "lines"]);
    expect(kindsFor("list-2", presented)).toEqual(["heading", "taskListSummary"]);
  });

  it("minifies an older assistant task list and leaves capture receipts unchanged", () => {
    const reply = entry("reply", "assistant", `${first}\n${second}`, "2026-12-02T00:00:00Z");
    const capture = entry(
      "capture",
      "system",
      `Added to your tasks:\n${first}`,
      "2026-12-02T00:30:00Z",
    );
    const latest = entry("list-2", "system", backlogText([first]), "2026-12-02T01:00:00Z");
    const presented = presentTaskLists(flattenThreadMessages([reply, capture, latest]), {
      latestKey: latestTaskListMessageKey([reply, capture, latest]),
      expandedKeys: new Set(),
    });
    expect(kindsFor("reply", presented)).toEqual(["heading", "taskListSummary"]);
    expect(kindsFor("capture", presented)).toEqual(["heading", "lines", "part"]);
    expect(kindsFor("list-2", presented)).toEqual(["heading", "taskListSummary"]);
  });

  it("keeps surrounding prose when minifying a mixed assistant reply", () => {
    const reply = entry(
      "reply",
      "assistant",
      `Here is a shortlist.\n${first}\n${second}\nI would start with One.`,
      "2026-12-02T00:00:00Z",
    );
    const later = entry("list-2", "system", backlogText([first, second]), "2026-12-02T01:00:00Z");
    const presented = presentTaskLists(flattenThreadMessages([reply, later]), {
      latestKey: threadMessageKey(later),
      expandedKeys: new Set(),
    });
    expect(kindsFor("reply", presented)).toEqual(["heading", "lines", "taskListSummary", "lines"]);
  });

  it("does not minify a single task card", () => {
    const card = entry("card", "assistant", first);
    const rows = flattenThreadMessages([card]);
    expect(latestTaskListMessageKey([card])).toBeNull();
    expect(presentTaskLists(rows, { latestKey: null, expandedKeys: new Set() })).toEqual(rows);
  });

  it("treats a one-task /list as a task list", () => {
    const older = entry("list-1", "system", backlogText([first]), "2026-12-02T00:00:00Z");
    const note = entry("user-1", "user", "ok", "2026-12-02T00:30:00Z");
    const newer = entry("list-2", "system", backlogText([second]), "2026-12-02T01:00:00Z");
    expect(latestTaskListMessageKey([older, note, newer])).toBe(threadMessageKey(newer));
    const presented = presentTaskLists(flattenThreadMessages([older, note, newer]), {
      latestKey: threadMessageKey(newer),
      expandedKeys: new Set(),
    });
    expect(kindsFor("list-1", presented)).toEqual(["heading", "taskListSummary"]);
    expect(kindsFor("list-2", presented)).toEqual(["heading", "taskListSummary"]);
  });

  it("leaves an empty backlog as a single sentence", () => {
    const empty = entry(
      "empty",
      "system",
      "Your open backlog is empty. Plan your next steps here, or add a task with New task.",
    );
    const rows = flattenThreadMessages([empty]);
    expect(latestTaskListMessageKey([empty])).toBeNull();
    expect(presentTaskLists(rows, { latestKey: null, expandedKeys: new Set() })).toEqual(rows);
    expect(kindsFor("empty", rows)).toEqual(["heading", "lines"]);
  });

  it("restores a merged older cluster when its newest key is expanded", () => {
    const firstList = entry("list-1", "system", backlogText([first]), "2026-12-02T00:00:00Z");
    const secondList = entry(
      "list-2",
      "system",
      backlogText([first, second]),
      "2026-12-02T01:00:00Z",
    );
    const note = entry("user-1", "user", "ok", "2026-12-02T01:30:00Z");
    const latest = entry("list-3", "system", backlogText([third]), "2026-12-02T02:00:00Z");
    const presented = presentTaskLists(
      flattenThreadMessages([firstList, secondList, note, latest]),
      {
        latestKey: threadMessageKey(latest),
        expandedKeys: new Set([threadMessageKey(secondList)]),
      },
    );
    expect(kindsFor("list-2", presented)).toEqual(["heading", "taskListSummary", "part", "part"]);
    expect(presented.find((row) => row.kind === "taskListSummary")).toMatchObject({
      expanded: true,
      taskIds: ["t_AAAAAAA1", "t_AAAAAAA2"],
    });
    expect(taskIdsOf(presented.filter((row) => row.entry.message.id !== "list-3"))).toEqual([
      "t_AAAAAAA1",
      "t_AAAAAAA2",
    ]);
  });

  it("chooses the latest task list from the full thread, not only the loaded page", () => {
    const firstList = entry("list-1", "system", backlogText([first]), "2026-12-02T00:00:00Z");
    const reply = entry("reply", "assistant", `${first}\n${second}`, "2026-12-02T01:00:00Z");
    const thirdList = entry("list-3", "system", backlogText([second]), "2026-12-02T02:00:00Z");
    const full = [firstList, reply, thirdList];
    const latestKey = latestTaskListMessageKey(full);
    expect(latestKey).toBe(threadMessageKey(thirdList));
    const visible = flattenThreadMessages(full.slice(0, 2));
    const presented = presentTaskLists(visible, {
      latestKey,
      expandedKeys: new Set(),
    });
    expect(presented.filter((row) => row.kind === "heading")).toHaveLength(1);
    expect(presented.find((row) => row.kind === "taskListSummary")).toMatchObject({
      taskIds: ["t_AAAAAAA1", "t_AAAAAAA2"],
    });
    expect(presented.some((row) => row.kind === "part")).toBe(false);
  });
});
