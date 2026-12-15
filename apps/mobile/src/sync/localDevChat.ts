import type {
  Actor,
  BatchCommand,
  ChatId,
  ChatMessage,
  ChatStreamItem,
  Event,
  FoldedEntities,
} from "@yatma/core";
import { assistantMessageId, BatchId } from "@yatma/core";

import { readLocalOpenRouterCredentials } from "../features/settings/localModelSettings";
import {
  LOCAL_DEV_MODEL_TOOLS,
  localDevSystemPrompt,
  runLocalDevTool,
  type LocalDevWorkspace,
  type LocalDevWrite,
} from "./localDevTools";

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

function localDevChatUrl(): string {
  if (typeof window !== "undefined" && window.location?.origin.startsWith("https://")) {
    return `${window.location.origin}${LOCAL_DEV_CHAT_PATH}`;
  }
  return `https://localhost:8081${LOCAL_DEV_CHAT_PATH}`;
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
    return "Save an OpenRouter API key in Settings, or set OPENROUTER_API_KEY in .env.dev.";
  }
  if (status === 404) {
    return "Restart pnpm dev:web so Metro can proxy OpenRouter.";
  }
  try {
    const parsed = JSON.parse(body) as { error?: { message?: string } | string };
    const error = parsed.error;
    if (typeof error === "string" && error.trim()) return error;
    if (error && typeof error === "object" && typeof error.message === "string" && error.message.trim()) {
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
    return {};
  }
}

/** One unsigned Metro turn: workspace context, then up to four tool rounds, then the reply. */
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
  readonly onApplied?: (change: LocalDevWrite) => void;
  readonly handlers: LocalDevChatHandlers;
}): Promise<void> {
  const credentials = await readLocalOpenRouterCredentials(input.accountId);
  const turnId = `turn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const model = credentials?.model ?? "openai/gpt-4o-mini";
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

  let workspace = input.workspace;
  let full = "";
  let usedTool = false;
  for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
    const message = await requestModel(headers, model, messages);
    const calls = message.tool_calls ?? [];
    if (calls.length === 0) {
      full = message.content ?? "";
      break;
    }
    usedTool = true;
    if (message.content?.trim()) full = message.content;
    messages.push({
      role: "assistant",
      content: message.content ?? "",
      tool_calls: calls,
    });
    for (const call of calls) {
      const result = await runLocalDevTool(
        call.function.name,
        parseToolArguments(call.function.arguments),
        workspace,
        (commands, context) => input.executeLocalCommands(commands, { ...context, actor }),
        (change) => {
          changes.push(...change.events);
          input.onApplied?.({ ...change, events: [...changes] });
        },
        batchId,
      );
      workspace = result.workspace;
      messages.push({ role: "tool", tool_call_id: call.id, content: result.content });
    }
  }
  if (!full.trim()) {
    if (!usedTool) throw new Error("The model returned an empty reply.");
    full = "Updated your tasks.";
  }
  input.handlers.onItem({ kind: "text_delta", text: full });

  await input.executeLocalCommands([
    {
      type: "chat.message",
      chatId: input.chatId,
      messageId: assistantMessageId(turnId),
      role: "assistant",
      text: full,
    },
  ]);
  input.handlers.onItem({ kind: "done", chatId: input.chatId, turnId });
}

async function requestModel(
  headers: Record<string, string>,
  model: string,
  messages: readonly ModelMessage[],
): Promise<ModelMessage> {
  let response: Response;
  try {
    response = await fetch(localDevChatUrl(), {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        messages,
        tools: LOCAL_DEV_MODEL_TOOLS,
      }),
    });
  } catch {
    throw new Error("Restart pnpm dev:web so Metro can proxy OpenRouter.");
  }
  if (!response.ok) {
    throw new Error(failureMessage(response.status, await response.text().catch(() => "")));
  }
  const body = (await response.json()) as { choices?: ReadonlyArray<{ message?: ModelMessage }> };
  const message = body.choices?.[0]?.message;
  if (!message) throw new Error("The model returned an empty reply.");
  return message;
}

/** Metro unsigned chat can talk to OpenRouter without a Worker URL. */
export function canSendLocalDevChat(
  isDev = typeof __DEV__ !== "undefined" && __DEV__,
): boolean {
  return isDev;
}
