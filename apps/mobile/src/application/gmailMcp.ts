import {
  matchesEmail,
  maxProjectMessages,
  senderAddress,
  type ProjectEmailRule,
  type ProjectMessage,
} from "@yatma/core";
import { Schema } from "effect";

export const gmailScope = "https://www.googleapis.com/auth/gmail.readonly";
const endpoint = "https://gmailmcp.googleapis.com/mcp/v1self";
const failure = "Gmail could not finish checking messages. Try again.";
const Identifier = Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9_-]{1,128}$/));
const Message = Schema.Struct({
  id: Identifier,
  sender: Schema.String,
  subject: Schema.optional(Schema.String),
  date: Schema.optional(Schema.String),
  internalDate: Schema.optional(Schema.String),
  labelIds: Schema.optional(Schema.Array(Schema.String)),
  plaintextBody: Schema.optional(Schema.String),
  snippet: Schema.optional(Schema.String),
});
type Message = typeof Message.Type;
const Thread = Schema.Struct({
  id: Identifier,
  messageCount: Schema.optional(Schema.Number),
  messages: Schema.optional(Schema.Array(Message)),
});
const Search = Schema.Struct({
  threads: Schema.optional(Schema.Array(Thread)),
  nextPageToken: Schema.optional(Schema.String),
  omittedContent: Schema.optional(Schema.Unknown),
});
type ToolName = "search_threads" | "get_thread" | "get_message";

function resultData(raw: string, id: number) {
  const responses = raw.trimStart().startsWith("{")
    ? [raw]
    : raw
        .split(/\r?\n\r?\n/)
        .map((event) =>
          event
            .split(/\r?\n/)
            .filter((line) => line.startsWith("data:"))
            .map((line) => line.slice(5))
            .join("\n"),
        )
        .filter(Boolean);
  for (const body of responses) {
    const response = JSON.parse(body);
    if (response.id !== id) continue;
    const result = response.result;
    if (response.error || !result || result.isError) throw Error(failure);
    if (result.structuredContent != null) return result.structuredContent;
    const text = result.content?.find((part: { type: string }) => part.type === "text")?.text;
    if (typeof text === "string") return JSON.parse(text);
  }
  throw Error(failure);
}

function gmailTools(token: string, fetcher: typeof fetch, signal?: AbortSignal) {
  let sequence = 0;
  return async function call<A>(
    name: ToolName,
    args: Record<string, unknown>,
    output: Schema.Decoder<A>,
  ) {
    const id = ++sequence;
    const controller = new AbortController();
    const cancel = () => controller.abort();
    if (signal?.aborted) throw Error(failure);
    signal?.addEventListener("abort", cancel);
    const timer = setTimeout(cancel, 20000);
    try {
      const response = await fetcher(endpoint, {
        method: "POST",
        redirect: "error",
        signal: controller.signal,
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id,
          method: "tools/call",
          params: { name, arguments: args },
        }),
      });
      if (response.status === 403)
        throw Error(
          "Gmail access was blocked. Check Google permissions and that the Gmail MCP API is enabled.",
        );
      if (response.status === 401) throw Error("Sign in to Gmail again and allow read access.");
      if (!response.ok) throw Error(failure);
      try {
        const data = resultData(await response.text(), id);
        if (!data || typeof data !== "object" || Array.isArray(data)) throw Error(failure);
        if (
          name === "search_threads" &&
          Object.keys(data).length &&
          !(
            "threads" in data ||
            "nextPageToken" in data ||
            "omittedContent" in data ||
            "resultCountEstimate" in data
          )
        )
          throw Error(failure);
        return Schema.decodeUnknownSync(output)(data);
      } catch {
        throw Error(failure);
      }
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
    }
  };
}

function queryFor(rule: ProjectEmailRule) {
  if (rule.kind === "subject") return 'subject:"' + rule.value + '"';
  return 'from:"' + (rule.kind === "domain" ? "@" : "") + rule.value + '"';
}

function candidate(message: Message, rules: readonly ProjectEmailRule[], since: number) {
  const sender = senderAddress(message.sender);
  const title = message.subject?.trim() || "(No subject)";
  const date = message.internalDate ? Number(message.internalDate) : Date.parse(message.date ?? "");
  if (
    !sender ||
    !Number.isFinite(new Date(date).getTime()) ||
    date < since ||
    message.labelIds?.some((label) => ["SENT", "DRAFT", "SPAM", "TRASH"].includes(label)) ||
    !matchesEmail(rules, sender, message.subject ?? "")
  )
    return null;
  return { sender, title: title.slice(0, 500), date: new Date(date).toISOString() };
}

/** Only matching incoming messages are fetched in full. Never persist tokens, bodies or attachments. */
export async function fetchProjectMail(
  input: {
    email: string;
    token: string;
    rules: readonly ProjectEmailRule[];
    since: number;
    known: ReadonlySet<string>;
    signal?: AbortSignal;
  },
  fetcher: typeof fetch = fetch,
) {
  const call = gmailTools(input.token, fetcher, input.signal);
  const seen = new Set(input.known);
  const selected = new Map<string, { date: string; snippet?: string }>();
  let omitted = false;
  // Gmail's date operator uses midnight. Overlap the search and enforce the precise cutoff locally.
  const after = new Date(input.since - 86400000).toISOString().slice(0, 10).replaceAll("-", "/");
  const threads = new Set<string>();
  for (let i = 0; i < input.rules.length; i += 8) {
    const terms = input.rules
      .slice(i, i + 8)
      .map(queryFor)
      .join(" OR ");
    const query = "after:" + after + " -in:sent (" + terms + ")";
    const tokens = new Set<string>();
    let pageToken: string | undefined;
    do {
      if (pageToken) {
        if (tokens.has(pageToken) || tokens.size >= 20)
          throw Error("Narrow your project email rules and try again.");
        tokens.add(pageToken);
      }
      const page = await call(
        "search_threads",
        { query, pageSize: 50, view: "THREAD_VIEW_MINIMAL", pageToken },
        Search,
      );
      if (page.omittedContent) omitted = true;
      for (const thread of page.threads ?? []) {
        if (threads.has(thread.id)) continue;
        threads.add(thread.id);
        let candidates = thread.messages ?? [];
        if (!candidates.length || (thread.messageCount ?? 0) > candidates.length) {
          const full = await call(
            "get_thread",
            { threadId: thread.id, messageFormat: "MINIMAL" },
            Thread,
          );
          if (full.id !== thread.id) throw Error(failure);
          candidates = full.messages ?? [];
        }
        for (const message of candidates) {
          if (seen.has(message.id)) continue;
          const header = candidate(message, input.rules, input.since);
          if (!header) continue;
          seen.add(message.id);
          selected.set(message.id, { date: header.date, snippet: message.snippet });
          if (selected.size > maxProjectMessages) {
            const oldest = [...selected].reduce((a, b) => (a[1].date < b[1].date ? a : b));
            selected.delete(oldest[0]);
            omitted = true;
          }
        }
      }
      pageToken = page.nextPageToken;
    } while (pageToken);
  }
  const messages: ProjectMessage[] = [];
  for (const [id, summary] of selected) {
    const detail = await call(
      "get_message",
      { messageId: id, messageFormat: "PLAIN_TEXT" },
      Message,
    );
    if (detail.id !== id) throw Error(failure);
    const header = candidate(detail, input.rules, input.since);
    if (!header) continue;
    messages.push({
      id,
      ...header,
      excerpt: (detail.plaintextBody?.trim() || detail.snippet || summary.snippet || "").slice(
        0,
        500,
      ),
      url:
        "https://mail.google.com/mail/u/?authuser=" +
        encodeURIComponent(input.email) +
        "#all/" +
        id,
    });
  }
  return { messages, omitted };
}
