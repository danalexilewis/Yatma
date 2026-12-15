import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import type { BatchCommand } from "./batch.ts";
import type { FoldedEntities } from "./fold.ts";
import { TaskId, type ChatId } from "./ids.ts";
import { MATRIX_QUADRANTS } from "./matrix.ts";
import { isOpenTask, sortTasksByPosition } from "./rules.ts";
import { Title, type Placement, type Quadrant, type Task, type TaskPriority } from "./schemas.ts";
import { PrioritisationMethod, type StackPreferences } from "./stackSchemas.ts";
import { selectThreadTasks } from "./thread.ts";

export const DEFAULT_APPROVED_METHODS: readonly PrioritisationMethod[] = [
  "eisenhower",
  "importance",
  "rank",
  "cards",
];

export type PrioritisationBucket = {
  readonly id: string;
  readonly label: string;
  readonly short: string;
};

export type PrioritisationMethodDef = {
  readonly id: PrioritisationMethod;
  readonly command: `/${PrioritisationMethod}`;
  readonly title: string;
  readonly intro: string;
  readonly field: "quadrant" | "priority" | "position";
  readonly buckets: readonly PrioritisationBucket[] | null;
};

/** Four shipped lenses. Card pick ranks by pairwise comparison; the rest write a visible bucket or order. */
export const PRIORITISATION_METHODS: readonly PrioritisationMethodDef[] = [
  {
    id: "eisenhower",
    command: "/eisenhower",
    title: "Eisenhower",
    intro: "Urgent versus important.",
    field: "quadrant",
    buckets: MATRIX_QUADRANTS.map((quadrant) => ({
      id: quadrant.key,
      label: quadrant.label,
      short:
        quadrant.key === "do"
          ? "Do"
          : quadrant.key === "schedule"
            ? "Schedule"
            : quadrant.key === "delegate"
              ? "Delegate"
              : "Eliminate",
    })),
  },
  {
    id: "importance",
    command: "/importance",
    title: "Importance",
    intro: "How important is each of these?",
    field: "priority",
    buckets: [
      { id: "high", label: "High", short: "High" },
      { id: "medium", label: "Medium", short: "Medium" },
      { id: "low", label: "Low", short: "Low" },
      { id: "none", label: "None", short: "None" },
    ],
  },
  {
    id: "rank",
    command: "/rank",
    title: "Rank",
    intro: "Put these in order.",
    field: "position",
    buckets: null,
  },
  {
    id: "cards",
    command: "/cards",
    title: "Card pick",
    intro: "Which matters more?",
    field: "position",
    buckets: null,
  },
];

export function methodDef(id: PrioritisationMethod): PrioritisationMethodDef {
  return PRIORITISATION_METHODS.find((method) => method.id === id)!;
}

export function methodByCommand(command: string): PrioritisationMethodDef | undefined {
  const name = command.trim().toLowerCase();
  return PRIORITISATION_METHODS.find((method) => method.command === name);
}

/** Missing preference means every shipped method is approved. An empty list means none. */
export function resolvedApprovedMethods(
  preferences: StackPreferences | undefined,
): readonly PrioritisationMethod[] {
  const stored = preferences?.approvedPrioritisationMethods;
  if (stored === undefined) return DEFAULT_APPROVED_METHODS;
  const seen = new Set<PrioritisationMethod>();
  const ordered: PrioritisationMethod[] = [];
  for (const method of stored) {
    if (seen.has(method)) continue;
    seen.add(method);
    ordered.push(method);
  }
  return ordered;
}

export function isApprovedMethod(
  preferences: StackPreferences | undefined,
  method: PrioritisationMethod,
): boolean {
  return resolvedApprovedMethods(preferences).includes(method);
}

export function withApprovedMethod(
  preferences: StackPreferences | undefined,
  method: PrioritisationMethod,
): PrioritisationMethod[] {
  const current = resolvedApprovedMethods(preferences);
  if (current.includes(method)) return [...current];
  return [...current, method];
}

export function withoutApprovedMethod(
  preferences: StackPreferences | undefined,
  method: PrioritisationMethod,
): PrioritisationMethod[] {
  return resolvedApprovedMethods(preferences).filter((entry) => entry !== method);
}

const BaselineTask = Schema.Struct({
  id: TaskId,
  baseline: Schema.NullOr(Schema.String),
});

const OpenPrioritisationSession = Schema.Struct({
  v: Schema.Literal(1),
  status: Schema.Literal("open"),
  method: PrioritisationMethod,
  perspective: Schema.optional(Schema.String.check(Schema.isMaxLength(200))),
  tasks: Schema.Array(BaselineTask).check(Schema.isMaxLength(200)),
  ranked: Schema.optional(Schema.Array(TaskId)),
  pending: Schema.optional(Schema.Array(TaskId)),
  lo: Schema.optional(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))),
  hi: Schema.optional(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))),
});

const ClosedCount = Schema.Struct({
  bucket: Schema.String,
  count: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
});

const ClosedItem = Schema.Struct({
  beforeValue: Schema.optional(Schema.NullOr(Schema.String)),
  beforeRank: Schema.optional(Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))),
  id: TaskId,
  title: Title,
  notes: Schema.optional(Schema.String),
  imageUrl: Schema.optional(Schema.NullOr(Schema.String)),
  projectImageUrl: Schema.optional(Schema.NullOr(Schema.String)),
  value: Schema.NullOr(Schema.String),
});

const ClosedPrioritisationSession = Schema.Struct({
  v: Schema.Literal(1),
  status: Schema.Literal("closed"),
  method: PrioritisationMethod,
  changed: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  counts: Schema.optional(Schema.Array(ClosedCount)),
  items: Schema.optional(Schema.Array(ClosedItem).check(Schema.isMaxLength(200))),
});

const NeedsApprovalPrioritisationSession = Schema.Struct({
  v: Schema.Literal(1),
  status: Schema.Literal("needs_approval"),
  method: PrioritisationMethod,
});

export const PrioritisationSession = Schema.Union([
  OpenPrioritisationSession,
  ClosedPrioritisationSession,
  NeedsApprovalPrioritisationSession,
]);
export type PrioritisationSession = typeof PrioritisationSession.Type;
export type OpenPrioritisationSession = typeof OpenPrioritisationSession.Type;
export type ClosedPrioritisationSession = typeof ClosedPrioritisationSession.Type;

const FENCE_OPEN = /```prioritise[^\n]*\n/i;

export type PrioritisationMessage = {
  readonly body: string;
  readonly session: PrioritisationSession | null;
};

/** Split a durable chat body from its prioritise fence. An unfinished fence stays hidden. */
export function parsePrioritisationMessage(text: string): PrioritisationMessage {
  const start = text.search(/```prioritise\b/i);
  if (start < 0) return { body: text, session: null };
  const afterOpen = text.slice(start);
  const opened = FENCE_OPEN.exec(afterOpen);
  if (!opened) return { body: text.slice(0, start).trimEnd(), session: null };
  const rest = afterOpen.slice(opened[0].length);
  const closeAt = rest.search(/(?:^|\n)```[ \t]*(?:\n|$)/);
  if (closeAt < 0) return { body: text.slice(0, start).trimEnd(), session: null };
  const raw = rest.slice(0, closeAt).trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { body: text.slice(0, start).trimEnd(), session: null };
  }
  const decoded = Schema.decodeUnknownOption(PrioritisationSession)(parsed);
  return {
    body: text.slice(0, start).trimEnd(),
    session: Option.isSome(decoded) ? decoded.value : null,
  };
}

/** Intro line plus a canonical fence the thread can render. */
export function formatPrioritisationMessage(body: string, session: PrioritisationSession): string {
  const json = JSON.stringify(session);
  const intro = body.trim();
  return intro
    ? `${intro}\n\n\`\`\`prioritise\n${json}\n\`\`\``
    : `\`\`\`prioritise\n${json}\n\`\`\``;
}

export function sessionIntro(session: Extract<PrioritisationSession, { status: "open" }>): string {
  const perspective = session.perspective?.trim();
  if (perspective) return perspective;
  return methodDef(session.method).intro;
}

function fieldValue(task: Task, method: PrioritisationMethod): string | null {
  const field = methodDef(method).field;
  if (field === "quadrant") return task.quadrant;
  if (field === "priority") return task.priority ?? null;
  return task.position;
}

function baselineTasks(
  tasks: readonly Task[],
  method: PrioritisationMethod,
): OpenPrioritisationSession["tasks"] {
  return tasks.map((task) => ({ id: task.id, baseline: fieldValue(task, method) }));
}

export type CardProgress = {
  readonly ranked: readonly TaskId[];
  readonly pending: readonly TaskId[];
  readonly lo: number;
  readonly hi: number;
};

/** First item is seeded; every later item binary-inserts by pairwise comparison. */
export function startCardProgress(ids: readonly TaskId[]): CardProgress {
  if (ids.length === 0) return { ranked: [], pending: [], lo: 0, hi: 0 };
  const [first, ...pending] = ids;
  return { ranked: [first!], pending, lo: 0, hi: 1 };
}

export function cardProgressOf(session: OpenPrioritisationSession): CardProgress {
  if (session.method !== "cards") return startCardProgress(session.tasks.map((task) => task.id));
  if (session.ranked && session.pending && session.lo !== undefined && session.hi !== undefined) {
    return { ranked: session.ranked, pending: session.pending, lo: session.lo, hi: session.hi };
  }
  return startCardProgress(session.tasks.map((task) => task.id));
}

export function nextCardPair(
  progress: CardProgress,
): { readonly candidate: TaskId; readonly pivot: TaskId } | null {
  const candidate = progress.pending[0];
  if (!candidate || progress.ranked.length === 0) return null;
  if (progress.lo >= progress.hi) return null;
  const mid = progress.lo + Math.floor((progress.hi - progress.lo) / 2);
  const pivot = progress.ranked[mid];
  return pivot ? { candidate, pivot } : null;
}

function insertAt(ranked: readonly TaskId[], index: number, id: TaskId): TaskId[] {
  return [...ranked.slice(0, index), id, ...ranked.slice(index)];
}

function commitCardInsert(
  progress: CardProgress,
  index: number,
): {
  readonly progress: CardProgress;
  readonly inserted: TaskId | null;
  readonly insertIndex: number | null;
} {
  const candidate = progress.pending[0];
  if (!candidate) return { progress, inserted: null, insertIndex: null };
  const clamped = Math.max(0, Math.min(index, progress.ranked.length));
  const ranked = insertAt(progress.ranked, clamped, candidate);
  return {
    progress: {
      ranked,
      pending: progress.pending.slice(1),
      lo: 0,
      hi: ranked.length,
    },
    inserted: candidate,
    insertIndex: clamped,
  };
}

/**
 * Binary-insert the pending candidate.
 * x2 jumps to the end of the remaining range instead of asking the next pair.
 */
export function applyCardDecision(
  progress: CardProgress,
  winner: TaskId,
  strength: 1 | 2,
): {
  readonly progress: CardProgress;
  readonly inserted: TaskId | null;
  readonly insertIndex: number | null;
} {
  const pair = nextCardPair(progress);
  if (!pair) {
    if (progress.pending.length > 0 && progress.lo >= progress.hi) {
      return commitCardInsert(progress, progress.lo);
    }
    return { progress, inserted: null, insertIndex: null };
  }
  const mid = progress.lo + Math.floor((progress.hi - progress.lo) / 2);
  const candidateWins = winner === pair.candidate;
  if (strength === 2) {
    return commitCardInsert(progress, candidateWins ? progress.lo : progress.hi);
  }
  const lo = candidateWins ? progress.lo : mid + 1;
  const hi = candidateWins ? mid : progress.hi;
  const narrowed = { ...progress, lo, hi };
  if (lo >= hi) return commitCardInsert(narrowed, lo);
  return { progress: narrowed, inserted: null, insertIndex: null };
}

/** Place the inserted task among the session ranking; global order follows that neighbor. */
export function placementForInsert(rankedBefore: readonly TaskId[], index: number): Placement {
  if (rankedBefore.length === 0) return { kind: "top" };
  if (index <= 0) return { kind: "before", taskId: rankedBefore[0]! };
  if (index >= rankedBefore.length) return { kind: "after", taskId: rankedBefore.at(-1)! };
  return { kind: "before", taskId: rankedBefore[index]! };
}

export function withCardProgress(
  session: OpenPrioritisationSession,
  progress: CardProgress,
): OpenPrioritisationSession {
  return {
    ...session,
    ranked: [...progress.ranked],
    pending: [...progress.pending],
    lo: progress.lo,
    hi: progress.hi,
  };
}

export type SessionResult = {
  readonly changed: number;
  readonly counts: readonly { readonly bucket: string; readonly count: number }[];
};

/** Compare each session task to its stored baseline. Later edits after close are ignored. */
export function sessionResult(
  session: OpenPrioritisationSession,
  tasks: ReadonlyMap<TaskId, Task>,
): SessionResult {
  const method = session.method;
  const buckets = methodDef(method).buckets;
  const tally = new Map<string, number>();
  let changed = 0;
  for (const entry of session.tasks) {
    const task = tasks.get(entry.id);
    if (!task || task.deletedAt) continue;
    const current = fieldValue(task, method);
    if (current === entry.baseline) continue;
    changed += 1;
    if (!buckets) continue;
    const bucket = current ?? (method === "importance" ? "none" : "unsorted");
    tally.set(bucket, (tally.get(bucket) ?? 0) + 1);
  }
  const counts = buckets
    ? buckets
        .map((bucket) => ({ bucket: bucket.id, count: tally.get(bucket.id) ?? 0 }))
        .filter((row) => row.count > 0)
    : [];
  return { changed, counts };
}

export function closeSession(
  session: OpenPrioritisationSession,
  tasks: ReadonlyMap<TaskId, Task>,
  projects?: FoldedEntities["projects"],
): ClosedPrioritisationSession {
  const result = sessionResult(session, tasks);
  const live = session.tasks.flatMap((entry) => {
    const task = tasks.get(entry.id);
    return task && !task.deletedAt ? [task] : [];
  });
  const ordered =
    session.method === "rank" || session.method === "cards" ? sortTasksByPosition(live) : live;
  const baseline = new Map(session.tasks.map((entry) => [entry.id, entry.baseline]));
  const ranked = methodDef(session.method).field === "position";
  const originalOrder = ranked
    ? sortTasksByPosition(live.map((task) => ({
        ...task, position: baseline.get(task.id) ?? task.position,
      })))
    : [];
  const ranks = new Map(originalOrder.map((task, index) => [task.id, index + 1]));
  const items = ordered.map((task) => ({
    ...(ranked
      ? { beforeRank: ranks.get(task.id)! }
      : { beforeValue: baseline.get(task.id) ?? null }),
    id: task.id,
    title: task.title,
    notes: task.notes,
    imageUrl: task.imageUrl ?? null,
    projectImageUrl: task.projectId ? (projects?.get(task.projectId)?.imageUrl ?? null) : null,
    value: fieldValue(task, session.method),
  }));
  return {
    v: 1,
    status: "closed",
    method: session.method,
    changed: ranked ? ordered.filter((task, index) => ranks.get(task.id) !== index + 1).length : result.changed,
    ...(result.counts.length > 0 ? { counts: result.counts } : {}),
    ...(items.length > 0 ? { items } : {}),
  };
}

/** Closed receipt copy. Rank and card pick report a reorder count. */
export function formatClosedSummary(session: ClosedPrioritisationSession): string {
  const method = methodDef(session.method);
  if (!method.buckets) {
    const noun = session.changed === 1 ? "item" : "items";
    return `${method.title} · ${session.changed} reordered ${noun}`;
  }
  const parts = (session.counts ?? []).map((row) => {
    const bucket = method.buckets?.find((entry) => entry.id === row.bucket);
    return `${row.count} ${bucket?.short ?? row.bucket}`;
  });
  const changed = `${session.changed} changed`;
  return parts.length > 0
    ? `${method.title} · ${changed} · ${parts.join(", ")}`
    : `${method.title} · ${changed}`;
}

export type OpenPrioritisationPlan =
  | {
      readonly ok: true;
      readonly commands: BatchCommand[];
      readonly session: OpenPrioritisationSession;
      readonly taskCount: number;
      readonly closedPrevious: number;
    }
  | {
      readonly ok: false;
      readonly code: "unapproved" | "no_methods" | "too_many_tasks";
      readonly message: string;
    };

function ensureChatCommands(folded: FoldedEntities, chatId: ChatId): BatchCommand[] {
  if (folded.chats.has(chatId)) return [];
  return [{ type: "chat.create", chatId, input: { projectId: null, title: "My thread" } }];
}

function scopedTasks(folded: FoldedEntities, taskIds: readonly string[] | undefined): Task[] {
  if (!taskIds || taskIds.length === 0) return selectThreadTasks(folded);
  const wanted = new Set(taskIds);
  return sortTasksByPosition([...folded.tasks.values()]).filter(
    (task) => wanted.has(task.id) && isOpenTask(task),
  );
}

export function closeOpenSessionCommands(
  folded: FoldedEntities,
  chatId: ChatId,
): { readonly commands: BatchCommand[]; readonly closed: number } {
  const chat = folded.chats.get(chatId);
  if (!chat) return { commands: [], closed: 0 };
  const commands: BatchCommand[] = [];
  for (const message of chat.messages) {
    const parsed = parsePrioritisationMessage(message.text);
    if (parsed.session?.status !== "open") continue;
    const closed = closeSession(parsed.session, folded.tasks, folded.projects);
    commands.push({
      type: "chat.message",
      chatId,
      messageId: message.id,
      role: message.role,
      text: formatPrioritisationMessage(formatClosedSummary(closed), closed),
    });
  }
  return { commands, closed: commands.length };
}

function openSessionFor(
  method: PrioritisationMethod,
  tasks: readonly Task[],
  perspective: string | undefined,
): OpenPrioritisationSession {
  const session: OpenPrioritisationSession = {
    v: 1,
    status: "open",
    method,
    tasks: baselineTasks(tasks, method),
    ...(perspective?.trim() ? { perspective: perspective.trim().slice(0, 200) } : {}),
  };
  if (method !== "cards") return session;
  const progress = startCardProgress(tasks.map((task) => task.id));
  return withCardProgress(session, progress);
}

/** Plan the system message for an approved method. Closes any earlier open card in this thread. */
export function planOpenPrioritisation(input: {
  readonly method: PrioritisationMethod;
  readonly chatId: ChatId;
  readonly messageId: string;
  readonly folded: FoldedEntities;
  readonly approved: readonly PrioritisationMethod[];
  readonly taskIds?: readonly string[];
  readonly perspective?: string;
}): OpenPrioritisationPlan {
  if (input.approved.length === 0) {
    return {
      ok: false,
      code: "no_methods",
      message: "No prioritisation methods are approved.",
    };
  }
  if (!input.approved.includes(input.method)) {
    return {
      ok: false,
      code: "unapproved",
      message: `${methodDef(input.method).title} is not an approved method.`,
    };
  }
  const tasks = scopedTasks(input.folded, input.taskIds);
  if (tasks.length > 200)
    return {
      ok: false,
      code: "too_many_tasks",
      message: "Choose up to 200 tasks. Ask Yatma to prioritise a project or a smaller selection.",
    };
  const session = openSessionFor(input.method, tasks, input.perspective);
  const previous = closeOpenSessionCommands(input.folded, input.chatId);
  return {
    ok: true,
    session,
    taskCount: tasks.length,
    closedPrevious: previous.closed,
    commands: [
      ...ensureChatCommands(input.folded, input.chatId),
      ...previous.commands,
      {
        type: "chat.message",
        chatId: input.chatId,
        messageId: input.messageId,
        role: "system",
        text: formatPrioritisationMessage(sessionIntro(session), session),
      },
    ],
  };
}

export function planNeedsApproval(input: {
  readonly method: PrioritisationMethod;
  readonly chatId: ChatId;
  readonly messageId: string;
  readonly folded: FoldedEntities;
}): BatchCommand[] {
  const session: PrioritisationSession = {
    v: 1,
    status: "needs_approval",
    method: input.method,
  };
  return [
    ...ensureChatCommands(input.folded, input.chatId),
    {
      type: "chat.message",
      chatId: input.chatId,
      messageId: input.messageId,
      role: "system",
      text: formatPrioritisationMessage(
        `${methodDef(input.method).title} is not approved.`,
        session,
      ),
    },
  ];
}

export function planClosePrioritisation(input: {
  readonly chatId: ChatId;
  readonly messageId: string;
  readonly folded: FoldedEntities;
}): BatchCommand[] {
  const message = input.folded.chats
    .get(input.chatId)
    ?.messages.find((entry) => entry.id === input.messageId);
  if (!message) return [];
  const parsed = parsePrioritisationMessage(message.text);
  if (parsed.session?.status !== "open") return [];
  const closed = closeSession(parsed.session, input.folded.tasks, input.folded.projects);
  return [
    {
      type: "chat.message",
      chatId: input.chatId,
      messageId: input.messageId,
      role: message.role,
      text: formatPrioritisationMessage(formatClosedSummary(closed), closed),
    },
  ];
}

export function planCardDecision(input: {
  readonly chatId: ChatId;
  readonly messageId: string;
  readonly folded: FoldedEntities;
  readonly winner: TaskId;
  readonly strength: 1 | 2;
}): BatchCommand[] {
  const message = input.folded.chats
    .get(input.chatId)
    ?.messages.find((entry) => entry.id === input.messageId);
  if (!message) return [];
  const parsed = parsePrioritisationMessage(message.text);
  if (parsed.session?.status !== "open" || parsed.session.method !== "cards") return [];
  const progress = cardProgressOf(parsed.session);
  const decision = applyCardDecision(progress, input.winner, input.strength);
  const next = withCardProgress(parsed.session, decision.progress);
  const commands: BatchCommand[] = [];
  if (decision.inserted && decision.insertIndex !== null) {
    commands.push({
      type: "task.update",
      input: {
        taskId: decision.inserted,
        placement: placementForInsert(progress.ranked, decision.insertIndex),
      },
    });
  }
  commands.push({
    type: "chat.message",
    chatId: input.chatId,
    messageId: input.messageId,
    role: message.role,
    text: formatPrioritisationMessage(parsed.body, next),
  });
  return commands;
}

export function importanceBucket(priority: TaskPriority | null | undefined): string {
  return priority ?? "none";
}

export function eisenhowerBucket(quadrant: Quadrant | null | undefined): string {
  return quadrant ?? "unsorted";
}
