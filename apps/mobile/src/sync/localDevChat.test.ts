import {
  assistantMessageId,
  DeviceId,
  PERSONAL_THREAD_ID,
  ProjectId,
  TaskId,
  type BatchCommand,
  type Task,
} from "@yatma/core";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const readLocal = vi.fn();
vi.mock("../features/settings/localModelSettings", () => ({
  readLocalOpenRouterCredentials: (...args: unknown[]) => readLocal(...args),
}));

import { localChatEndpoint, parseOpenRouterSseDelta, sendLocalDevChatTurn } from "./localDevChat";
import type { LocalDevWorkspace } from "./localDevTools";

const projectId = ProjectId.make("p_01234567");

function welcomeTask(): Task {
  return {
    id: TaskId.make("t_AAAAAAA1"),
    projectId,
    title: "Welcome to Yatma",
    notes: "",
    dueDate: null,
    status: "todo",
    quadrant: null,
    position: "m",
    createdAt: "2026-12-02T00:00:00.000Z",
    createdBy: { kind: "user", deviceId: DeviceId.make("device-1") },
    updatedAt: "2026-12-02T00:00:00.000Z",
    completedAt: null,
    deletedAt: null,
    lastReason: null,
  };
}

function workspace(): LocalDevWorkspace {
  const task = welcomeTask();
  return {
    projects: new Map(),
    tasks: new Map([[task.id, task]]),
    pages: new Map(),
    chats: new Map(),
    skills: new Map(),
  };
}

describe("local-dev OpenRouter chat", () => {
  beforeEach(() => {
    readLocal.mockReset();
    readLocal.mockResolvedValue({
      apiKey: "sk-or-v1-local-dev-secret",
      model: "openai/gpt-4o-mini",
    });
  });

  it("only uses the proxy on a loopback development origin and requires a personal key elsewhere", () => {
    const api = "https://openrouter.ai/api/v1/chat/completions";
    expect(localChatEndpoint(false, undefined, true)).toBe(api);
    expect(localChatEndpoint(false, "https://localhost:8081", true)).toBe(api);
    expect(localChatEndpoint(true, "https://localhost.invalid", true)).toBe(api);
    expect(localChatEndpoint(true, "https://localhost:8081", false)).toContain("/_yatma/dev/");
    expect(() => localChatEndpoint(false, undefined, false)).toThrow("Settings");
  });

  it("never sends a signed-in workspace to local tools or to a personal model key", async () => {
    await expect(
      sendLocalDevChatTurn({
        accountId: "other",
        chatId: PERSONAL_THREAD_ID,
        text: "plan",
        history: [],
        workspace: workspace(),
        executeLocalCommands: vi.fn(),
        handlers: { onItem: vi.fn() },
      }),
    ).rejects.toThrow("local workspace");
    expect(readLocal).not.toHaveBeenCalled();
  });

  it("commits a read-only continuation through the durable reply callback", async () => {
    const executeLocalCommands = vi.fn();
    const commitReply = vi.fn(async () => {});
    const fetch = vi.fn(async (_url: string, init: RequestInit) => {
      expect(JSON.parse(String(init.body)).tools).toEqual([]);
      return Response.json({ choices: [{ message: { content: "Continued" } }] });
    });
    vi.stubGlobal("fetch", fetch);
    try {
      const input = {
        accountId: null,
        chatId: PERSONAL_THREAD_ID,
        text: "continue",
        history: [],
        workspace: workspace(),
        executeLocalCommands,
        commitReply,
        attemptId: "test-attempt",
        readOnly: true,
        handlers: { onItem: vi.fn() },
      };
      await sendLocalDevChatTurn(input);
      expect(commitReply).toHaveBeenCalledWith(expect.objectContaining({
        messageId: assistantMessageId("test-attempt"),
        text: "Continued",
      }));
      fetch.mockResolvedValueOnce(Response.json({ choices: [{ message: { tool_calls: [
        { id: "write", function: { name: "apply_changes", arguments: "{}" } },
      ] } }] }));
      await expect(sendLocalDevChatTurn(input)).rejects.toThrow("read-only continuation");
      expect(commitReply).toHaveBeenCalledTimes(1);
      expect(executeLocalCommands).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("ignores calls arriving after Stop and never reports rejected writes as successful", async () => {
    const controller = new AbortController();
    const executeLocalCommands = vi.fn(async (_commands: readonly BatchCommand[]) => {});
    const input = {
      accountId: null,
      chatId: PERSONAL_THREAD_ID,
      text: "plan",
      history: [],
      workspace: workspace(),
      executeLocalCommands,
      handlers: { onItem: vi.fn() },
    };
    let stop = true;
    let round = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        const ops = stop
          ? [{ op: "create_task", title: "Late" }]
          : [{ op: "create_task", title: "First" }, null];
        if (stop) controller.abort();
        return Response.json({
          choices: [
            {
              message: {
                role: "assistant",
                content: "Saving...",
                tool_calls: [
                  {
                    id: "c" + ++round,
                    type: "function",
                    function: {
                      name: "apply_changes",
                      arguments: JSON.stringify({ reason: "Plan", ops }),
                    },
                  },
                ],
              },
            },
          ],
        });
      }),
    );
    try {
      await sendLocalDevChatTurn({ ...input, signal: controller.signal });
      expect(executeLocalCommands).not.toHaveBeenCalled();
      stop = false;
      await sendLocalDevChatTurn(input);
      expect(executeLocalCommands).toHaveBeenCalledOnce();
      expect(executeLocalCommands.mock.calls[0]?.[0]?.[0]).toMatchObject({
        type: "chat.message",
        text: "No changes were saved.",
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("parses streamed content and ignores the terminal frame", () => {
    expect(parseOpenRouterSseDelta('data: {"choices":[{"delta":{"content":"Hello"}}]}')).toBe(
      "Hello",
    );
    expect(parseOpenRouterSseDelta("data: [DONE]")).toBe("");
    expect(parseOpenRouterSseDelta("event: ping")).toBe("");
  });

  it("stops a retired local model before sending any workspace data", async () => {
    readLocal.mockResolvedValue({ apiKey: "fake-key", model: "google/gemini-4-neon" });
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    try {
      await expect(
        sendLocalDevChatTurn({
          accountId: null,
          chatId: PERSONAL_THREAD_ID,
          text: "hello",
          history: [],
          workspace: workspace(),
          executeLocalCommands: vi.fn(),
          handlers: { onItem: vi.fn() },
        }),
      ).rejects.toThrow("Settings → AI chat");
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("explains an unavailable route without retrying a more expensive model", async () => {
    const fetch = vi.fn(async () =>
      Response.json({ error: { message: "No endpoints found" } }, { status: 404 }),
    );
    vi.stubGlobal("fetch", fetch);
    try {
      await expect(
        sendLocalDevChatTurn({
          accountId: null,
          chatId: PERSONAL_THREAD_ID,
          text: "hello",
          history: [],
          workspace: workspace(),
          executeLocalCommands: vi.fn(),
          handlers: { onItem: vi.fn() },
        }),
      ).rejects.toThrow("Try the other model in Settings → AI chat");
      expect(fetch).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("sends the live task list and commits the assistant reply", async () => {
    const bodies: unknown[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: { body: string }) => {
        bodies.push(JSON.parse(init.body));
        return {
          ok: true,
          status: 200,
          json: async () => ({
            choices: [
              {
                message: {
                  role: "assistant",
                  content: "You have [Welcome to Yatma](task:t_AAAAAAA1).",
                },
              },
            ],
          }),
        };
      }),
    );
    const items: unknown[] = [];
    const executeLocalCommands = vi.fn(async () => {});
    await sendLocalDevChatTurn({
      accountId: null,
      chatId: PERSONAL_THREAD_ID,
      text: "view the tasks in yatma",
      history: [],
      workspace: workspace(),
      executeLocalCommands,
      handlers: { onItem: (item) => items.push(item) },
    });
    const request = bodies[0] as { messages: Array<{ content: string }>; tools: unknown[] };
    expect(request).toMatchObject({
      model: "openai/gpt-4o-mini",
      provider: { max_price: { prompt: 0.15, completion: 0.6 } },
    });
    expect(request.messages[0]?.content).toContain("Welcome to Yatma");
    expect(request.tools).toEqual(
      expect.arrayContaining([expect.objectContaining({ type: "function" })]),
    );
    expect(items).toContainEqual({
      kind: "text_delta",
      text: "You have [Welcome to Yatma](task:t_AAAAAAA1).",
    });
    const turnId = (items[0] as { turnId: string }).turnId;
    expect(executeLocalCommands).toHaveBeenCalledWith([
      {
        type: "chat.message",
        chatId: PERSONAL_THREAD_ID,
        messageId: assistantMessageId(turnId),
        role: "assistant",
        text: "You have [Welcome to Yatma](task:t_AAAAAAA1).",
      },
    ]);
    vi.unstubAllGlobals();
  });

  it("writes a task when the model calls apply_changes", async () => {
    let round = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        round += 1;
        const message =
          round <= 2
            ? {
                role: "assistant",
                content: "",
                tool_calls: [
                  {
                    id: "call-1",
                    type: "function",
                    function: {
                      name: "apply_changes",
                      arguments: JSON.stringify({
                        reason: "Add the afternoon plan",
                        ops: [{ op: "create_task", title: "Cook" }],
                      }),
                    },
                  },
                ],
              }
            : { role: "assistant", content: "Added Cook." };
        return { ok: true, status: 200, json: async () => ({ choices: [{ message }] }) };
      }),
    );
    const executeLocalCommands = vi.fn(async (_commands: readonly BatchCommand[]) => {});
    await sendLocalDevChatTurn({
      accountId: null,
      chatId: PERSONAL_THREAD_ID,
      text: "update my tasks",
      history: [],
      workspace: workspace(),
      executeLocalCommands,
      handlers: { onItem: () => {} },
    });
    // The model sent the same tool call twice. Only the task and final reply are written.
    expect(round).toBe(3);
    expect(executeLocalCommands).toHaveBeenCalledTimes(2);
    expect(executeLocalCommands.mock.calls[0]?.[0]?.[0]).toMatchObject({
      type: "task.create",
      input: { title: "Cook", reason: "Add the afternoon plan" },
    });
    vi.unstubAllGlobals();
  });
});
