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

import { parseOpenRouterSseDelta, sendLocalDevChatTurn } from "./localDevChat";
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

  it("parses streamed content and ignores the terminal frame", () => {
    expect(
      parseOpenRouterSseDelta('data: {"choices":[{"delta":{"content":"Hello"}}]}'),
    ).toBe("Hello");
    expect(parseOpenRouterSseDelta("data: [DONE]")).toBe("");
    expect(parseOpenRouterSseDelta("event: ping")).toBe("");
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
    expect(request.messages[0]?.content).toContain("Welcome to Yatma");
    expect(request.tools).toEqual(expect.arrayContaining([expect.objectContaining({ type: "function" })]));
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
          round === 1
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
    expect(executeLocalCommands.mock.calls[0]?.[0]?.[0]).toMatchObject({
      type: "task.create",
      input: { title: "Cook", reason: "Add the afternoon plan" },
    });
    vi.unstubAllGlobals();
  });
});
