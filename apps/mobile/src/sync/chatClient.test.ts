import { describe, expect, it, vi } from "vite-plus/test";

const mocks = vi.hoisted(() => ({
  loadOutboxEvents: vi.fn(),
  getSyncMeta: vi.fn(),
  setSyncMeta: vi.fn(),
  getSyncEngine: vi.fn(),
  syncMeta: new Map<string, string>(),
}));

vi.mock("../db/database", () => ({
  getSyncMeta: mocks.getSyncMeta,
  loadOutboxEvents: mocks.loadOutboxEvents,
  setSyncMeta: mocks.setSyncMeta,
}));
vi.mock("./engine", () => ({ getSyncEngine: mocks.getSyncEngine }));

import {
  findActiveChatTurn,
  getChatTurn,
  observeChatTurn,
  resumeChatTurn,
  sendChatTurn,
} from "./chatClient";

mocks.getSyncMeta.mockImplementation(async (key: string) => mocks.syncMeta.get(key) ?? null);
mocks.setSyncMeta.mockImplementation(async (key: string, value: string) => {
  mocks.syncMeta.set(key, value);
});

function resetMeta(): void {
  mocks.syncMeta.clear();
}

describe("chat turn client", () => {
  it("rejects a legacy start before reading or sending private task events", async () => {
    const client = { turnStart: vi.fn() };
    mocks.getSyncEngine.mockReturnValue({ client });
    mocks.loadOutboxEvents.mockResolvedValue([{ title: "private-task-marker" }]);
    await expect(
      sendChatTurn({
        projectId: null,
        text: "help with my tasks",
        handlers: { onItem: vi.fn() },
      }),
    ).rejects.toThrow("Hosted agents are unavailable");
    expect(mocks.loadOutboxEvents).not.toHaveBeenCalled();
    expect(client.turnStart).not.toHaveBeenCalled();
  });

  it("replays terminal turn text and batches, then clears the stored turn ID", async () => {
    resetMeta();
    mocks.syncMeta.set("chat.activeTurn:chat-1", "turn-complete");
    const receipt = {
      turnId: "turn-complete",
      chatId: "chat-1",
      batchId: "batch-1",
      status: "completed",
    };
    const events = [{ id: "event-1" }];
    const client = {
      turnGet: vi.fn().mockResolvedValue({
        receipt,
        resultText: "finished",
        batches: [{ batchId: "batch-1", events, summary: "Created a task" }],
        error: null,
      }),
      turnObserve: vi.fn(),
    };
    mocks.getSyncEngine.mockReturnValue({ client });
    const items: unknown[] = [];

    await expect(
      resumeChatTurn({
        chatId: receipt.chatId,
        handlers: { onItem: (item) => items.push(item) },
      }),
    ).resolves.toMatchObject({ receipt });

    expect(items).toEqual([
      { kind: "started", chatId: receipt.chatId, turnId: receipt.turnId },
      { kind: "text_delta", text: "finished" },
      { kind: "changes", batchId: "batch-1", events, summary: "Created a task" },
      { kind: "done", chatId: receipt.chatId, turnId: receipt.turnId },
    ]);
    expect(client.turnObserve).not.toHaveBeenCalled();
    await expect(findActiveChatTurn(receipt.chatId)).resolves.toBeNull();
  });

  it("resumes a running turn from seq 1 and retains its ID if observation drops", async () => {
    resetMeta();
    mocks.syncMeta.set("chat.activeTurn:chat-1", "turn-running");
    const receipt = {
      turnId: "turn-running",
      chatId: "chat-1",
      batchId: "batch-1",
      status: "running",
    };
    const client = {
      turnGet: vi.fn().mockResolvedValue({ receipt, resultText: null, batches: [], error: null }),
      turnObserve: vi.fn().mockReturnValue({
        ready: Promise.resolve(),
        completion: Promise.reject(new Error("socket closed")),
      }),
    };
    mocks.getSyncEngine.mockReturnValue({ client });

    await expect(
      resumeChatTurn({
        chatId: receipt.chatId,
        handlers: { onItem: () => {} },
      }),
    ).rejects.toThrow("socket closed");
    expect(client.turnObserve).toHaveBeenCalledWith(
      { turnId: receipt.turnId, after: 1 },
      expect.any(Function),
    );
    await expect(findActiveChatTurn(receipt.chatId)).resolves.toBe(receipt.turnId);
  });
});
