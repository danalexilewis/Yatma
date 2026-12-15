import type {
  Actor,
  BatchCommand,
  ChatId,
  ChatMessage,
  ChatStreamItem,
  Event,
  FoldedEntities,
} from "@yatma/core";
import { assistantMessageId, BatchId, DEFAULT_CHAT_MODEL, openRouterRouting } from "@yatma/core";

import { localPlanningDay } from "../application/dailyStack";
import { readLocalOpenRouterCredentials } from "../features/settings/localModelSettings";
import { localDevSystemPrompt } from "./localDevTools";
import { createWorkspaceMcp, type LocalDevWorkspace, type LocalDevWrite } from "./workspaceMcp";

type LocalDevChatHandlers = {
  readonly onItem: (item: ChatStreamItem) => void;
};

type ModelToolCall = {
  readonly id: string;
  readonly type?: string;
  readonly function: { readonly name: string; readonly arguments: string };
};

type ModelMessage = {
  readonly role: string;
  readonly content?: string | null;
  readonly tool_calls?: readonly ModelToolCall[];
  readonly tool_call_id?: string;
};

export const LOCAL_DEV_CHAT_PATH = "/_yatma/dev/openrouter/chat/completions";
const MAX_TOOL_ROUNDS = 4;

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

/** The development proxy is loopback-only. Other builds require the person's own saved key. */
export function localChatEndpoint(
  isDev: boolean,
  origin: string | undefined,
  hasKey: boolean,
): string {
  if (isDev && origin && /^https:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin))
    return origin + LOCAL_DEV_CHAT_PATH;
  if (!hasKey) throw new Error("Add an OpenRouter API key in Settings → AI chat to use Yatma.");
  return OPENROUTER_URL;
}

/** Pull text out of one OpenRouter chat-completions SSE line. */
export function parseOpenRouterSseDelta(line: string): string {
  const trimmed = line.trim();
  if (!trimmed.startsWith("data:")) return "";
  const data = trimmed.slice("data:".length).trim();
  if (!data || data === "[DONE]") return "";
  try {
    const parsed = JSON.parse(data) as {
      choices?: ReadonlyArray<{ delta?: { content?: unknown } }>;
    };
    const content = parsed.choices?.[0]?.delta?.content;
    return typeof content === "string" ? content : "";
  } catch {
    return "";
  }
}

function failureMessage(status: number, body: string): string {
  if (status === 401) {
    return "Save an OpenRouter API key in Settings → AI chat, or check the key you saved.";
  }
  try {
    const parsed = JSON.parse(body) as { error?: { message?: string } | string };
    const error = parsed.error;
    if (status === 404 && error) {
      return "OpenRouter has no available route for this model within your limits. Try another model in Settings → AI chat.";
    }
    if (typeof error === "string" && error.trim()) return error;
    if (
      error &&
      typeof error === "object" &&
      typeof error.message === "string" &&
      error.message.trim()
    ) {
      return error.message;
    }
  } catch {
    /* keep the status fallback */
  }

  return `OpenRouter request failed (${status}).`;
}

function parseToolArguments(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Run an unsigned workspace turn with a bounded sequence of local tool calls. */
export async function sendLocalDevChatTurn(input: {
  readonly accountId: string | null;
  readonly chatId: ChatId;
  readonly text: string;
  readonly history: readonly ChatMessage[];
  readonly workspace: LocalDevWorkspace;
  readonly executeLocalCommands: (
    commands: readonly BatchCommand[],
    context?: { readonly batchId?: BatchId; readonly actor?: Actor },
  ) => Promise<{ readonly events: readonly Event[]; readonly folded: FoldedEntities } | void>;
  readonly signal?: AbortSignal;
  readonly executeCurrentLocalCommands?: (
    plan: (workspace: FoldedEntities) => readonly BatchCommand[],
    context: { readonly batchId: BatchId; readonly actor: Actor },
  ) => Promise<{ readonly events: readonly Event[]; readonly folded: FoldedEntities }>;
  readonly onApplied?: (change: LocalDevWrite) => void;
  readonly handlers: LocalDevChatHandlers;
}): Promise<void> {
  if (input.accountId) throw new Error("Local chat is available in the local workspace only.");
  const credentials = await readLocalOpenRouterCredentials(input.accountId);
  const endpoint = localChatEndpoint(
    typeof __DEV__ !== "undefined" && __DEV__,
    typeof window !== "undefined" ? window.location?.origin : undefined,
    !!credentials?.apiKey,
  );
  const turnId = `turn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const model = credentials?.model ?? DEFAULT_CHAT_MODEL;
  const actor = { kind: "agent" as const, chatId: input.chatId, model };
  const batchId = BatchId.make(`local:${turnId}`);
  const changes: Event[] = [];
  const started: ChatStreamItem = { kind: "started", chatId: input.chatId, turnId };
  input.handlers.onItem(started);

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (credentials?.apiKey) headers.Authorization = `Bearer ${credentials.apiKey}`;

  const prior = input.history
    .filter((message) => message.role === "user" || message.role === "assistant")
    .slice(-12)
    .map((message) => ({ role: message.role, content: message.text }));
  const last = prior.at(-1);
  const messages: ModelMessage[] = [
    { role: "system", content: localDevSystemPrompt(input.workspace, new Date(), input.text) },
    ...prior,
    ...(last?.role === "user" && last.content === input.text
      ? []
      : [{ role: "user", content: input.text }]),
  ];

  const mcp = createWorkspaceMcp({
    workspace: input.workspace,
    batchId,
    signal: input.signal,
    execute: (plan) => {
      function includeToday(workspace: LocalDevWorkspace): readonly BatchCommand[] {
        const commands = plan(workspace);
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
        const date = localPlanningDay(new Date(), timezone);
        const schedulesToday = commands.some(
          (command) =>
            (command.type === "task.create" || command.type === "task.update") &&
            command.input.scheduledDate === date,
        );
        // Ensure the daily stack within the same transaction as the requested task write.
        return schedulesToday ? [...commands, { type: "day.ensure", date, timezone }] : commands;
      }
      return input.executeCurrentLocalCommands
        ? input.executeCurrentLocalCommands(includeToday, { batchId, actor })
        : input.executeLocalCommands(includeToday(input.workspace), { batchId, actor });
    },
    onApplied: (change) => {
      changes.push(...change.events);
      input.onApplied?.({ ...change, events: [...changes] });
    },
  });
  const tools = mcp["tools/list"]().tools.map(({ name, description, inputSchema }) => ({
    type: "function",
    function: { name, description, parameters: inputSchema },
  }));
  const receipts = new Map<string, string>();
  let full = "";
  let usedTool = false;
  let failed = false;
  for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
    if (input.signal?.aborted) return;
    const message = await requestModel(endpoint, headers, model, messages, tools, input.signal);
    const calls = message.tool_calls ?? [];
    if (calls.length === 0) {
      full = message.content ?? "";
      break;
    }
    usedTool = true;
    messages.push({ role: "assistant", content: message.content ?? "", tool_calls: calls });
    for (const call of calls) {
      if (input.signal?.aborted) return;
      // A repeated call within this turn must return its original IDs without replaying a write.
      const key = JSON.stringify([call.id, call.function.name, call.function.arguments]);
      let content = receipts.get(key);
      if (content === undefined) {
        input.handlers.onItem({
          kind: "tool_started",
          tool: call.function.name,
          toolCallId: call.id,
        });
        const result = await mcp["tools/call"]({
          name: call.function.name,
          arguments: parseToolArguments(call.function.arguments),
        });
        failed ||= !!result.isError;
        content = JSON.stringify(result.structuredContent);
        receipts.set(key, content);
      }
      messages.push({ role: "tool", tool_call_id: call.id, content });
    }
  }
  if (input.signal?.aborted) return;
  if (!full.trim()) {
    if (!usedTool) throw new Error("The model returned an empty reply.");
    full = changes.length
      ? failed
        ? "Some changes were saved. Review the change list for what went through."
        : "Saved the changes shown below."
      : "No changes were saved.";
  }
  const reply: BatchCommand = {
    type: "chat.message",
    chatId: input.chatId,
    messageId: assistantMessageId(turnId),
    role: "assistant",
    text: full,
  };
  await input.executeLocalCommands([reply]);
  input.handlers.onItem({ kind: "text_delta", text: full });
  input.handlers.onItem({ kind: "done", chatId: input.chatId, turnId });
}

async function requestModel(
  endpoint: string,
  headers: Record<string, string>,
  model: string,
  messages: readonly ModelMessage[],
  tools: readonly unknown[],
  signal?: AbortSignal,
): Promise<ModelMessage> {
  const routing = openRouterRouting(model);
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      ...(signal ? { signal } : {}),
      headers,
      body: JSON.stringify({
        ...routing,
        messages,
        tools,
      }),
    });
  } catch {
    if (signal?.aborted) return { role: "assistant" };
    throw new Error(
      endpoint === OPENROUTER_URL
        ? "Could not reach OpenRouter. Check your connection."
        : "Restart pnpm dev:web so Metro can proxy OpenRouter.",
    );
  }
  if (!response.ok) {
    throw new Error(failureMessage(response.status, await response.text().catch(() => "")));
  }
  const body = (await response.json()) as { choices?: ReadonlyArray<{ message?: ModelMessage }> };
  const message = body.choices?.[0]?.message;
  if (!message) throw new Error("The model returned an empty reply.");
  return message;
}
