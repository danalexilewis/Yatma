import { expect, it } from "vite-plus/test";

import {
  mergeSpokenTaskPatch,
  parseSpokenTaskUpdate,
  spokenPatchFromModel,
  spokenTaskChanges,
} from "./spokenTask.ts";

const today = "2026-12-19";

it("maps a labelled utterance and leaves an unknown label unmatched", () => {
  const patch = parseSpokenTaskUpdate(
    "Task name, Call the printer. Estimate, an hour. Priority, high. Scheduled date, today. Status, in progress. Cover, the workshop photo.",
    today,
  );
  expect(patch.title).toBe("Call the printer");
  expect(patch.estimateMinutes).toBe(60);
  expect(patch.priority).toBe("high");
  expect(patch.scheduledDate).toBe("today");
  expect(patch.status).toBe("in_progress");
  expect(patch.notes).toBeUndefined();
  expect(patch.dueDate).toBeUndefined();
  expect(patch.unmatched).toEqual(["Cover, the workshop photo"]);
  expect(patch.commit).toBe(false);
});

it("treats a trailing update as the save word", () => {
  const patch = parseSpokenTaskUpdate(
    "Task name, Call the printer. Estimate, 15 minutes. Priority, high. Due date, Friday. Description, waiting on the quote. Update.",
    today,
  );
  expect(patch.commit).toBe(true);
  expect(patch.title).toBe("Call the printer");
  expect(patch.estimateMinutes).toBe(15);
  expect(patch.priority).toBe("high");
  expect(patch.notes).toBe("waiting on the quote");
  expect(patch.dueDate).toBeUndefined();
  expect(patch.unmatched).toEqual(["Due date, Friday"]);
});

it("clears a blank estimate and rejects zero", () => {
  expect(parseSpokenTaskUpdate("Estimate, blank.", today).estimateMinutes).toBeNull();
  const zero = parseSpokenTaskUpdate("Estimate, 0.", today);
  expect(zero.estimateMinutes).toBeUndefined();
  expect(zero.unmatched).toEqual(["Estimate, 0"]);
});

it("keeps the later answer when a label is repeated", () => {
  const patch = parseSpokenTaskUpdate("Task name, First draft. Task name, Call the printer.", today);
  expect(patch.title).toBe("Call the printer");
  expect(patch.unmatched).toEqual(["Task name, First draft"]);
});

it("resolves today and tomorrow for a due date and leaves weekdays unmatched", () => {
  expect(parseSpokenTaskUpdate("Due date, tomorrow.", today).dueDate).toBe("2026-12-20");
  expect(parseSpokenTaskUpdate("Due date, December 25, 2026.", today).dueDate).toBe("2026-12-25");
  expect(parseSpokenTaskUpdate("Due date, Friday.", today).unmatched).toEqual(["Due date, Friday"]);
});

it("keeps model phrases unmatched when the record cannot be parsed", () => {
  expect(spokenPatchFromModel({ dueDate: "Friday" }, ["Due date, Friday"], today).unmatched).toEqual([
    "Due date, Friday",
  ]);
  expect(spokenPatchFromModel({ dueDate: "2026-12-25", unmatched: [] }, ["Due date, Friday"], today).dueDate).toBe(
    "2026-12-25",
  );
});

it("merges model fields into parser gaps and turns presets into dates", () => {
  const base = parseSpokenTaskUpdate("Task name, Call the printer. Due date, Friday. Update.", today);
  const merged = mergeSpokenTaskPatch(base, {
    dueDate: "2026-12-25",
    unmatched: [],
    commit: false,
  });
  expect(merged.title).toBe("Call the printer");
  expect(merged.dueDate).toBe("2026-12-25");
  expect(merged.unmatched).toEqual([]);
  expect(merged.commit).toBe(true);
  expect(spokenTaskChanges(merged, today)).toEqual({
    title: "Call the printer",
    dueDate: "2026-12-25",
  });
  expect(
    spokenTaskChanges(parseSpokenTaskUpdate("Scheduled date, later.", today), today).scheduledDate,
  ).toBeNull();
});
