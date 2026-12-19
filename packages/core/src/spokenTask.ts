import { addCalendarDays, isCalendarDate, scheduledDateForPreset, type SchedulePreset } from "./dates.ts";

/** Fields a spoken task update is allowed to change. */
export type SpokenTaskPatch = {
  readonly title?: string;
  readonly notes?: string;
  readonly estimateMinutes?: number | null;
  readonly priority?: "high" | "medium" | "low" | null;
  readonly scheduledDate?: SchedulePreset | string | null;
  readonly dueDate?: string | null;
  readonly status?: "todo" | "in_progress" | "done" | "cancelled";
  /** Phrases that named an unknown label, a weekday, or a value the field rejected. */
  readonly unmatched: readonly string[];
  /** True when the utterance ended with a standalone "update". */
  readonly commit: boolean;
};

const LABELS = [
  ["task name", "title"],
  ["scheduled date", "scheduledDate"],
  ["due date", "dueDate"],
  ["description", "notes"],
  ["estimate", "estimate"],
  ["priority", "priority"],
  ["status", "status"],
] as const;

type Field = (typeof LABELS)[number][1];

type Draft = {
  title?: string;
  notes?: string;
  estimateMinutes?: number | null;
  priority?: "high" | "medium" | "low" | null;
  scheduledDate?: SchedulePreset | string | null;
  dueDate?: string | null;
  status?: "todo" | "in_progress" | "done" | "cancelled";
};

const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

type Hit = {
  readonly field: Field;
  readonly label: string;
  readonly start: number;
  readonly valueStart: number;
};

/**
 * Read a labelled utterance into a task patch.
 * "Task name, Call the printer. Estimate, 15 minutes. Update."
 * Weekday names stay unmatched so a language model can resolve them.
 */
export function parseSpokenTaskUpdate(transcript: string, today: string): SpokenTaskPatch {
  const source = transcript.replace(/\s+/g, " ").trim();
  const commit = /(?:^|[.!?]\s+)update[.!]?\s*$/i.test(source);
  const body = commit ? source.replace(/(?:^|[.!?]\s+)update[.!]?\s*$/i, "").trim() : source;
  const hits = findLabels(body);
  const unmatched: string[] = [];
  const values: Draft = {};
  const raws: Partial<Record<Field, string>> = {};

  if (hits.length === 0) {
    if (body) unmatched.push(body);
    return { unmatched, commit };
  }

  const before = body.slice(0, hits[0]!.start).replace(/[.!?,:\s]+$/g, "").trim();
  if (before) unmatched.push(before);

  for (let index = 0; index < hits.length; index += 1) {
    const hit = hits[index]!;
    const next = hits[index + 1];
    const slice = body.slice(hit.valueStart, next ? next.start : body.length);
    const split = splitRemainder(slice);
    const value = split.value;
    const raw = `${hit.label}, ${value || "…"}`;
    if (split.rest) unmatched.push(split.rest);
    assign(hit.field, value, raw, today, values, raws, unmatched);
  }

  return { ...values, unmatched, commit };
}

/**
 * Keep parser fields, then fill gaps from a language-model patch.
 * The model's leftover phrases become the unmatched list.
 */
export function mergeSpokenTaskPatch(base: SpokenTaskPatch, extra: SpokenTaskPatch): SpokenTaskPatch {
  return {
    ...(base.title !== undefined ? { title: base.title } : extra.title !== undefined ? { title: extra.title } : {}),
    ...(base.notes !== undefined ? { notes: base.notes } : extra.notes !== undefined ? { notes: extra.notes } : {}),
    ...(base.estimateMinutes !== undefined
      ? { estimateMinutes: base.estimateMinutes }
      : extra.estimateMinutes !== undefined
        ? { estimateMinutes: extra.estimateMinutes }
        : {}),
    ...(base.priority !== undefined
      ? { priority: base.priority }
      : extra.priority !== undefined
        ? { priority: extra.priority }
        : {}),
    ...(base.scheduledDate !== undefined
      ? { scheduledDate: base.scheduledDate }
      : extra.scheduledDate !== undefined
        ? { scheduledDate: extra.scheduledDate }
        : {}),
    ...(base.dueDate !== undefined
      ? { dueDate: base.dueDate }
      : extra.dueDate !== undefined
        ? { dueDate: extra.dueDate }
        : {}),
    ...(base.status !== undefined ? { status: base.status } : extra.status !== undefined ? { status: extra.status } : {}),
    unmatched: extra.unmatched,
    commit: base.commit,
  };
}

/**
 * Accept a language-model record only when each field parses.
 * Anything else leaves the original phrases unmatched.
 */
export function spokenPatchFromModel(value: unknown, phrases: readonly string[], today: string): SpokenTaskPatch {
  if (typeof value !== "object" || value === null) return { unmatched: phrases, commit: false };
  const record = value as Record<string, unknown>;
  const lines: string[] = [];
  if (typeof record.title === "string") lines.push(`Task name, ${record.title}.`);
  if (typeof record.notes === "string") lines.push(`Description, ${record.notes}.`);
  if (record.estimateMinutes === null) lines.push("Estimate, blank.");
  else if (typeof record.estimateMinutes === "number") lines.push(`Estimate, ${record.estimateMinutes}.`);
  if (record.priority === null) lines.push("Priority, none.");
  else if (typeof record.priority === "string") lines.push(`Priority, ${record.priority}.`);
  if (record.scheduledDate === null) lines.push("Scheduled date, later.");
  else if (typeof record.scheduledDate === "string") lines.push(`Scheduled date, ${record.scheduledDate}.`);
  if (record.dueDate === null) lines.push("Due date, none.");
  else if (typeof record.dueDate === "string") lines.push(`Due date, ${record.dueDate}.`);
  if (typeof record.status === "string") lines.push(`Status, ${record.status}.`);
  if (lines.length === 0) return { unmatched: phrases, commit: false };
  const parsed = parseSpokenTaskUpdate(lines.join(" "), today);
  const modelUnmatched = Array.isArray(record.unmatched)
    ? record.unmatched.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : parsed.unmatched;
  const filled =
    parsed.title !== undefined ||
    parsed.notes !== undefined ||
    parsed.estimateMinutes !== undefined ||
    parsed.priority !== undefined ||
    parsed.scheduledDate !== undefined ||
    parsed.dueDate !== undefined ||
    parsed.status !== undefined;
  if (!filled) return { unmatched: phrases, commit: false };
  return { ...parsed, unmatched: modelUnmatched, commit: false };
}

/** Turn a clean patch into task-update fields. Presets use the planning date. */
export function spokenTaskChanges(patch: SpokenTaskPatch, today: string): {
  readonly title?: string;
  readonly notes?: string;
  readonly estimateMinutes?: number | null;
  readonly priority?: "high" | "medium" | "low" | null;
  readonly scheduledDate?: string | null;
  readonly dueDate?: string | null;
  readonly status?: "todo" | "in_progress" | "done" | "cancelled";
} {
  const scheduled =
    patch.scheduledDate === undefined
      ? undefined
      : patch.scheduledDate === "today" ||
          patch.scheduledDate === "this_week" ||
          patch.scheduledDate === "next_week" ||
          patch.scheduledDate === "later"
        ? scheduledDateForPreset(today, patch.scheduledDate)
        : patch.scheduledDate;
  return {
    ...(patch.title !== undefined ? { title: patch.title } : {}),
    ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
    ...(patch.estimateMinutes !== undefined ? { estimateMinutes: patch.estimateMinutes } : {}),
    ...(patch.priority !== undefined ? { priority: patch.priority } : {}),
    ...(scheduled !== undefined ? { scheduledDate: scheduled } : {}),
    ...(patch.dueDate !== undefined ? { dueDate: patch.dueDate } : {}),
    ...(patch.status !== undefined ? { status: patch.status } : {}),
  };
}

function findLabels(body: string): readonly Hit[] {
  const lower = body.toLowerCase();
  const hits: Hit[] = [];
  let cursor = 0;
  while (cursor < body.length) {
    let best: Hit | null = null;
    for (const [label, field] of LABELS) {
      let from = cursor;
      while (from < body.length) {
        const index = lower.indexOf(label, from);
        if (index < 0) break;
        const boundary = index === 0 || !/[a-z0-9]/i.test(body[index - 1] ?? "");
        const after = index + label.length;
        const separator = boundary ? body.slice(after).match(/^\s*(?:,|:|\bis\b)\s*/i) : null;
        if (boundary && separator) {
          const hit: Hit = {
            field,
            label: body.slice(index, after),
            start: index,
            valueStart: after + separator[0].length,
          };
          if (!best || hit.start < best.start) best = hit;
          break;
        }
        from = index + 1;
      }
    }
    if (!best) break;
    hits.push(best);
    cursor = best.valueStart;
  }
  return hits;
}

function splitRemainder(slice: string): { readonly value: string; readonly rest: string } {
  const trimmed = slice.replace(/[.!?]+\s*$/g, "").trim();
  const breakAt = trimmed.search(/[.!?]\s+\S/);
  if (breakAt < 0) return { value: trimmed, rest: "" };
  const value = trimmed.slice(0, breakAt).trim();
  const rest = trimmed.slice(breakAt).replace(/^[.!?\s]+/, "").trim();
  return { value, rest };
}

function assign(
  field: Field,
  value: string,
  raw: string,
  today: string,
  values: Draft,
  raws: Partial<Record<Field, string>>,
  unmatched: string[],
) {
  if (field === "title") {
    const parsed = parseTitle(value);
    if (!parsed.ok) return void unmatched.push(raw);
    if (values.title !== undefined && raws[field]) unmatched.push(raws[field]);
    values.title = parsed.value;
  } else if (field === "notes") {
    const parsed = parseNotes(value);
    if (!parsed.ok) return void unmatched.push(raw);
    if (values.notes !== undefined && raws[field]) unmatched.push(raws[field]);
    values.notes = parsed.value;
  } else if (field === "estimate") {
    const parsed = parseEstimate(value);
    if (!parsed.ok) return void unmatched.push(raw);
    if (values.estimateMinutes !== undefined && raws[field]) unmatched.push(raws[field]);
    values.estimateMinutes = parsed.value;
  } else if (field === "priority") {
    const parsed = parsePriority(value);
    if (!parsed.ok) return void unmatched.push(raw);
    if (values.priority !== undefined && raws[field]) unmatched.push(raws[field]);
    values.priority = parsed.value;
  } else if (field === "scheduledDate") {
    const parsed = parseScheduled(value);
    if (!parsed.ok) return void unmatched.push(raw);
    if (values.scheduledDate !== undefined && raws[field]) unmatched.push(raws[field]);
    values.scheduledDate = parsed.value;
  } else if (field === "dueDate") {
    const parsed = parseDue(value, today);
    if (!parsed.ok) return void unmatched.push(raw);
    if (values.dueDate !== undefined && raws[field]) unmatched.push(raws[field]);
    values.dueDate = parsed.value;
  } else {
    const parsed = parseStatus(value);
    if (!parsed.ok) return void unmatched.push(raw);
    if (values.status !== undefined && raws[field]) unmatched.push(raws[field]);
    values.status = parsed.value;
  }
  raws[field] = raw;
}

function parseTitle(value: string): { readonly ok: true; readonly value: string } | { readonly ok: false } {
  const title = value.replace(/\s+/g, " ").trim();
  if (!title || title.length > 200) return { ok: false };
  return { ok: true, value: title };
}

function parseNotes(value: string): { readonly ok: true; readonly value: string } | { readonly ok: false } {
  const notes = value.trim();
  if (notes.length > 2000) return { ok: false };
  return { ok: true, value: notes };
}

function parseEstimate(
  value: string,
): { readonly ok: true; readonly value: number | null } | { readonly ok: false } {
  const word = value.trim().toLowerCase();
  if (word === "" || ["none", "blank", "clear", "no estimate"].includes(word)) return { ok: true, value: null };
  const hour = word.match(/^(?:(\d+(?:\.\d+)?)|an|one)\s+hours?(?:\s+and\s+(\d+)\s+minutes?)?$/);
  const half = word === "half an hour" || word === "half hour";
  const minutesOnly = word.match(/^(\d+)\s*(?:minutes?|mins?)?$/);
  let minutes = 0;
  if (hour) minutes = Math.round(Number(hour[1] ?? 1) * 60 + Number(hour[2] ?? 0));
  else if (half) minutes = 30;
  else if (minutesOnly) minutes = Number(minutesOnly[1]);
  else return { ok: false };
  if (!(minutes > 0 && minutes <= 1440)) return { ok: false };
  return { ok: true, value: minutes };
}

function parsePriority(
  value: string,
): { readonly ok: true; readonly value: "high" | "medium" | "low" | null } | { readonly ok: false } {
  const word = value.trim().toLowerCase();
  if (["none", "no priority", "clear", "blank"].includes(word)) return { ok: true, value: null };
  if (word === "high" || word === "medium" || word === "low") return { ok: true, value: word };
  return { ok: false };
}

function parseScheduled(
  value: string,
): { readonly ok: true; readonly value: SchedulePreset | string } | { readonly ok: false } {
  const word = value.trim().toLowerCase();
  if (word === "today") return { ok: true, value: "today" };
  if (word === "this week") return { ok: true, value: "this_week" };
  if (word === "next week") return { ok: true, value: "next_week" };
  if (word === "later" || word === "none" || word === "unscheduled") return { ok: true, value: "later" };
  if (isCalendarDate(value.trim())) return { ok: true, value: value.trim() };
  if (WEEKDAYS.includes(word)) return { ok: false };
  return { ok: false };
}

function parseDue(
  value: string,
  today: string,
): { readonly ok: true; readonly value: string | null } | { readonly ok: false } {
  const word = value.trim().toLowerCase();
  if (["none", "no date", "clear", "blank"].includes(word)) return { ok: true, value: null };
  if (!isCalendarDate(today)) return { ok: false };
  if (word === "today") return { ok: true, value: today };
  if (word === "tomorrow") return { ok: true, value: addCalendarDays(today, 1) };
  if (isCalendarDate(value.trim())) return { ok: true, value: value.trim() };
  if (WEEKDAYS.includes(word)) return { ok: false };
  const spoken = spokenCalendarDate(word, today);
  if (spoken) return { ok: true, value: spoken };
  return { ok: false };
}

function parseStatus(
  value: string,
):
  | { readonly ok: true; readonly value: "todo" | "in_progress" | "done" | "cancelled" }
  | { readonly ok: false } {
  const word = value.trim().toLowerCase().replace(/[_-]+/g, " ");
  if (word === "todo" || word === "to do") return { ok: true, value: "todo" };
  if (word === "in progress") return { ok: true, value: "in_progress" };
  if (word === "done" || word === "complete" || word === "completed") return { ok: true, value: "done" };
  if (word === "cancelled" || word === "canceled") return { ok: true, value: "cancelled" };
  return { ok: false };
}

function spokenCalendarDate(word: string, today: string): string | null {
  const months = MONTHS.join("|");
  const dayFirst = word.match(new RegExp(`^(\\d{1,2})(?:st|nd|rd|th)?\\s+(${months})\\s+(\\d{4})$`));
  const monthFirst = word.match(new RegExp(`^(${months})\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})$`));
  const day = dayFirst ? Number(dayFirst[1]) : monthFirst ? Number(monthFirst[2]) : 0;
  const monthName = dayFirst ? dayFirst[2] : monthFirst ? monthFirst[1] : "";
  const year = dayFirst ? Number(dayFirst[3]) : monthFirst ? Number(monthFirst[3]) : 0;
  if (!day || !monthName || !year) return null;
  const month = MONTHS.indexOf(monthName) + 1;
  const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  if (!isCalendarDate(date)) return null;
  if (!today) return null;
  return date;
}
