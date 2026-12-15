import type { ChatId, ChatMessageRole, FoldedEntities, TaskStatus } from "@yatma/core";

const TASK_LIMIT = 12;
const MESSAGE_LIMIT = 12;

export type ConversationTaskHit = {
  readonly kind: "task";
  readonly taskId: string;
  readonly title: string;
  readonly status: TaskStatus;
  readonly deleted: boolean;
  readonly context: string;
};

export type ConversationMessageHit = {
  readonly kind: "message";
  readonly chatId: ChatId;
  readonly messageId: string;
  readonly role: ChatMessageRole;
  readonly at: string;
  readonly chatTitle: string;
  readonly snippet: string;
};

export type ConversationSearchResults = {
  readonly query: string;
  readonly tasks: readonly ConversationTaskHit[];
  readonly messages: readonly ConversationMessageHit[];
  readonly tasksTruncated: boolean;
  readonly messagesTruncated: boolean;
};

const EMPTY: ConversationSearchResults = {
  query: "",
  tasks: [],
  messages: [],
  tasksTruncated: false,
  messagesTruncated: false,
};

function searchTerms(query: string): string[] {
  return query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
}

function matches(haystack: string, terms: readonly string[]): boolean {
  const lower = haystack.toLocaleLowerCase();
  return terms.every((term) => lower.includes(term));
}

function excerpt(text: string, terms: readonly string[]): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (!flat) return "";
  const lower = flat.toLocaleLowerCase();
  let at = -1;
  for (const term of terms) {
    const found = lower.indexOf(term);
    if (found >= 0 && (at < 0 || found < at)) at = found;
  }
  if (at < 0) return flat.length > 140 ? `${flat.slice(0, 140)}…` : flat;
  const start = Math.max(0, at - 48);
  const end = Math.min(flat.length, start + 140);
  return `${start > 0 ? "…" : ""}${flat.slice(start, end)}${end < flat.length ? "…" : ""}`;
}

function taskContext(input: {
  readonly deleted: boolean;
  readonly status: TaskStatus;
  readonly project: string | null;
  readonly notesExcerpt: string;
}): string {
  const status = input.deleted
    ? "Deleted"
    : input.status === "done"
      ? "Completed"
      : input.status === "cancelled"
        ? "Cancelled"
        : input.status === "in_progress"
          ? "In progress"
          : "To do";
  return [status, input.project ?? "No project", input.notesExcerpt].filter(Boolean).join(" · ");
}

/** Local search across saved messages and tasks. Every term must appear. Results stay capped per group. */
export function searchConversation(
  state: Pick<FoldedEntities, "chats" | "tasks" | "projects">,
  query: string,
): ConversationSearchResults {
  const terms = searchTerms(query);
  if (terms.length === 0) return { ...EMPTY, query: query.trim() };

  const tasks = [...state.tasks.values()]
    .map((task) => {
      const titleMatch = matches(task.title, terms);
      const notesMatch = matches(task.notes, terms);
      return { task, titleMatch, notesMatch };
    })
    .filter((item) => item.titleMatch || item.notesMatch)
    .toSorted(
      (left, right) =>
        Number(right.titleMatch) - Number(left.titleMatch) ||
        left.task.title.localeCompare(right.task.title) ||
        left.task.id.localeCompare(right.task.id),
    );

  const messages: ConversationMessageHit[] = [];
  for (const chat of state.chats.values()) {
    const rawTitle = chat.title ?? "";
    const chatTitle = rawTitle.trim() || "Conversation";
    let matchedBody = false;
    for (const message of chat.messages) {
      if (!matches(message.text, terms)) continue;
      matchedBody = true;
      messages.push({
        kind: "message",
        chatId: chat.id,
        messageId: message.id,
        role: message.role,
        at: message.at,
        chatTitle,
        snippet: excerpt(message.text, terms),
      });
    }
    const titleMatch = matches(`${rawTitle}\n${chat.summary ?? ""}`, terms);
    const latest = chat.messages.at(-1);
    if (titleMatch && !matchedBody && latest) {
      messages.push({
        kind: "message",
        chatId: chat.id,
        messageId: latest.id,
        role: latest.role,
        at: latest.at,
        chatTitle,
        snippet: rawTitle.trim() || excerpt(latest.text, terms) || chatTitle,
      });
    }
  }
  messages.sort(
    (left, right) =>
      (left.at < right.at ? 1 : left.at > right.at ? -1 : 0) ||
      left.chatId.localeCompare(right.chatId) ||
      left.messageId.localeCompare(right.messageId),
  );

  return {
    query: query.trim(),
    tasks: tasks.slice(0, TASK_LIMIT).map((item) => ({
      kind: "task",
      taskId: item.task.id,
      title: item.task.title,
      status: item.task.status,
      deleted: item.task.deletedAt !== null,
      context: taskContext({
        deleted: item.task.deletedAt !== null,
        status: item.task.status,
        project: item.task.projectId
          ? (state.projects.get(item.task.projectId)?.title ?? null)
          : null,
        notesExcerpt: item.titleMatch ? "" : excerpt(item.task.notes, terms),
      }),
    })),
    messages: messages.slice(0, MESSAGE_LIMIT),
    tasksTruncated: tasks.length > TASK_LIMIT,
    messagesTruncated: messages.length > MESSAGE_LIMIT,
  };
}
